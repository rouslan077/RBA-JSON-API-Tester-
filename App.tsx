
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Sidebar } from './components/Sidebar';
import { JsonTree } from './components/JsonTree';
import { RawEditorModal } from './components/RawEditorModal';
import { FileSystemState, FileSystemItem, NodeType, JsonValueType, INITIAL_PAYLOAD, ToastMessage, VariantRegistry, UpdateEvent } from './types';
import { RotateCcw, RotateCw, Code, Check, PanelLeftClose, PanelLeft, ZoomIn, ZoomOut, Minimize2, Maximize2, X, Save, Clock, History, Search, ChevronUp, ChevronDown, Workflow, Box, Layers, HelpCircle, Command, MousePointer2, Copy, Trash2, AlertTriangle, CheckSquare, Plus, Clipboard, FolderOpen } from 'lucide-react';

const STORAGE_KEY = 'jsonSyncEditor_v3';
const VARIANTS_KEY = 'jsonSyncEditor_variants';
const UI_STATE_KEY = 'jsonSyncEditor_ui_v1';
const MAX_HISTORY = 20;

// --- Immutable Helpers for High Performance ---

const immutableSet = (obj: any, path: string, value: any): any => {
    const cleanPath = path.startsWith('root.') ? path.slice(5) : path;
    const parts = cleanPath.split(/[.\[\]]+/).filter(Boolean);
    
    const update = (current: any, depth: number): any => {
        if (depth === parts.length) return value;
        const key = parts[depth];
        
        if (Array.isArray(current)) {
            const idx = parseInt(key, 10);
            const newArr = [...current];
            newArr[idx] = update(current[idx], depth + 1);
            return newArr;
        } else if (typeof current === 'object' && current !== null) {
            return { ...current, [key]: update(current[key], depth + 1) };
        }
        return current;
    };
    return update(obj, 0);
};

const immutableBulkDelete = (data: any, pathsToDelete: Set<string>): any => {
    const process = (current: any, currentPath: string): any => {
        // If this node is marked, remove it
        if (pathsToDelete.has(currentPath)) return Symbol.for('DELETE');

        if (Array.isArray(current)) {
            const newArr = [];
            for(let i=0; i<current.length; i++) {
                const itemPath = `${currentPath}[${i}]`;
                const res = process(current[i], itemPath);
                if (res !== Symbol.for('DELETE')) {
                    newArr.push(res);
                }
            }
            return newArr;
        } else if (typeof current === 'object' && current !== null) {
            const newObj: any = {};
            for(const key in current) {
                 const itemPath = `${currentPath}.${key}`;
                 const res = process(current[key], itemPath);
                 if (res !== Symbol.for('DELETE')) {
                     newObj[key] = res;
                 }
            }
            return newObj;
        }
        return current;
    };

    const result = process(data, 'root');
    // If root itself is deleted, return empty object
    return result === Symbol.for('DELETE') ? {} : result;
};

const syncKeyAcrossObject = (obj: any, targetKey: string, newValue: any) => {
    if (Array.isArray(obj)) {
      obj.forEach(item => syncKeyAcrossObject(item, targetKey, newValue));
    } else if (typeof obj === 'object' && obj !== null) {
      for (const key in obj) {
        if (key === targetKey) {
          obj[key] = newValue;
        }
        if (typeof obj[key] === 'object' && obj[key] !== null) {
          syncKeyAcrossObject(obj[key], targetKey, newValue);
        }
      }
    }
};

// --- Helper: Recursive Paths Extraction ---
const getRecursivePaths = (data: any, currentPath: string): string[] => {
    let paths = [currentPath];
    if (Array.isArray(data)) {
        data.forEach((item, i) => {
            paths = [...paths, ...getRecursivePaths(item, `${currentPath}[${i}]`)];
        });
    } else if (typeof data === 'object' && data !== null) {
        Object.keys(data).forEach(key => {
            paths = [...paths, ...getRecursivePaths(data[key], `${currentPath}.${key}`)];
        });
    }
    return paths;
};

// --- Interactive Logo Component ---
const InteractiveLogo = () => {
    const svgRef = useRef<SVGSVGElement>(null);
    const [mouse, setMouse] = useState({ x: 0, y: 0 });
    const [hovering, setHovering] = useState(false);

    useEffect(() => {
        const handleMove = (e: MouseEvent) => {
            const { innerWidth, innerHeight } = window;
            // Normalize -1 to 1
            setMouse({
                x: (e.clientX - innerWidth / 2) / (innerWidth / 2),
                y: (e.clientY - innerHeight / 2) / (innerHeight / 2)
            });
        };
        window.addEventListener('mousemove', handleMove);
        return () => window.removeEventListener('mousemove', handleMove);
    }, []);

    const rotateX = -mouse.y * 25; // Tilt up/down
    const rotateY = mouse.x * 25;  // Tilt left/right
    
    // Boost rotation when hovering the component itself
    const speedMultiplier = hovering ? 3 : 1;

    return (
        <div 
            className="relative w-48 h-48 flex items-center justify-center mb-6 perspective-1000"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
        >
             <svg 
                ref={svgRef} 
                viewBox="0 0 100 100" 
                className="w-full h-full overflow-visible transition-transform duration-300 ease-out"
                style={{ 
                    transform: `rotateX(${rotateX}deg) rotateY(${rotateY}deg) ${hovering ? 'scale(1.1)' : 'scale(1)'}`,
                    filter: `drop-shadow(0 0 ${hovering ? '25px' : '10px'} rgba(34, 197, 94, ${hovering ? '0.5' : '0.3'}))`
                }}
             >
                 <defs>
                     <radialGradient id="coreGradient" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
                        <stop offset="0%" stopColor="#22c55e" stopOpacity="0.8" />
                        <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                     </radialGradient>
                 </defs>

                 {/* Outer Rotating Rings */}
                 <g className="origin-center" style={{ animation: `spin ${10 / speedMultiplier}s linear infinite` }}>
                    <circle cx="50" cy="50" r="40" stroke="#22c55e" strokeWidth="0.2" fill="none" opacity="0.3" strokeDasharray="5 5" />
                    <circle cx="50" cy="50" r="35" stroke="#22c55e" strokeWidth="0.5" fill="none" opacity="0.5" strokeDasharray="20 10" />
                 </g>
                 
                 <g className="origin-center" style={{ animation: `spin ${15 / speedMultiplier}s linear infinite reverse` }}>
                    <circle cx="50" cy="50" r="45" stroke="#22c55e" strokeWidth="0.1" fill="none" opacity="0.2" />
                 </g>

                 {/* Satellite Nodes (Parallax) */}
                 <g style={{ transform: `translate(${-mouse.x * 10}px, ${-mouse.y * 10}px)` }} className="transition-transform duration-100">
                    <circle cx="20" cy="50" r="2" fill="#22c55e">
                        <animate attributeName="opacity" values="0.4;1;0.4" dur="3s" repeatCount="indefinite" />
                    </circle>
                    <line x1="20" y1="50" x2="50" y2="50" stroke="#22c55e" strokeWidth="0.5" opacity="0.2" />
                    
                    <circle cx="80" cy="50" r="2" fill="#22c55e">
                         <animate attributeName="opacity" values="0.4;1;0.4" dur="4s" repeatCount="indefinite" />
                    </circle>
                    <line x1="80" y1="50" x2="50" y2="50" stroke="#22c55e" strokeWidth="0.5" opacity="0.2" />
                    
                    <circle cx="50" cy="20" r="2" fill="#22c55e">
                        <animate attributeName="opacity" values="0.4;1;0.4" dur="2.5s" repeatCount="indefinite" />
                    </circle>
                    <line x1="50" y1="20" x2="50" y2="50" stroke="#22c55e" strokeWidth="0.5" opacity="0.2" />
                 </g>

                 {/* Neural Core */}
                 <g style={{ transform: `translate(${mouse.x * 5}px, ${mouse.y * 5}px)` }}>
                     <circle cx="50" cy="50" r="12" fill="url(#coreGradient)" opacity="0.4" />
                     <circle cx="50" cy="50" r="6" fill="#22c55e" opacity="0.9">
                         <animate attributeName="r" values="6;7;6" dur="2s" repeatCount="indefinite" />
                     </circle>
                     <path d="M50 40 L55 50 L50 60 L45 50 Z" fill="#fff" opacity="0.8" className="animate-pulse" />
                 </g>
             </svg>
             <style>{`
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
             `}</style>
        </div>
    );
};

// --- Folder View Component ---
const FolderStateView = ({ 
    folderName, 
    onCreateFile,
    onDropFile
}: { 
    folderName: string, 
    onCreateFile: () => void,
    onDropFile: (e: React.DragEvent) => void 
}) => {
    const [isDragOver, setIsDragOver] = useState(false);

    return (
        <div 
            className={`flex flex-col items-center justify-center h-full relative overflow-hidden select-none transition-colors duration-300
                ${isDragOver ? 'bg-accent/10' : 'bg-gradient-to-b from-transparent to-bgSurface/20'} animate-fade-in
            `}
            onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!isDragOver) setIsDragOver(true);
            }}
            onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragOver(false);
            }}
            onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragOver(false);
                onDropFile(e);
            }}
        >
             {/* Decorative Background Elements */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-accent/5 blur-[100px] rounded-full pointer-events-none" />

            <div className="z-10 flex flex-col items-center justify-center pointer-events-none">
                <div className="scale-90 mb-6 hover:scale-100 transition-transform duration-500 pointer-events-auto">
                    <InteractiveLogo />
                </div>
                
                <div className="text-center space-y-3 max-w-md px-6 mb-12">
                    <h2 className="text-3xl font-bold text-white tracking-tight flex items-center justify-center gap-3">
                         <FolderOpen size={28} className="text-accent/80" />
                         <span className="text-accent">{folderName}</span>
                    </h2>
                    <p className="text-sm text-textMuted leading-relaxed opacity-70">
                        Workspace active. Add a new file to start editing.
                        {isDragOver && <span className="block text-accent font-bold mt-2">Drop to move file here!</span>}
                    </p>
                </div>

                <div className="pointer-events-auto">
                    <button 
                        onClick={(e) => {
                            e.stopPropagation();
                            onCreateFile();
                        }}
                        className="flex items-center gap-2 px-5 py-2.5 bg-accent text-black font-bold text-xs rounded-lg hover:bg-green-400 transition-all shadow-[0_0_20px_rgba(34,197,94,0.3)] hover:shadow-[0_0_30px_rgba(34,197,94,0.5)] transform hover:-translate-y-0.5"
                    >
                         <Plus size={14} strokeWidth={3} /> Create New Payload
                    </button>
                </div>
            </div>
        </div>
    );
};

export function App() {
  const [items, setItems] = useState<FileSystemState>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('edit');
  const [pendingParentId, setPendingParentId] = useState<string>('root'); 
  
  // Shortcuts Modal
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  
  const [expandAllToken, setExpandAllToken] = useState<number>(0); 

  // Persistence Guard
  const [isLoaded, setIsLoaded] = useState(false);
  
  const [lastUpdateEvent, setLastUpdateEvent] = useState<UpdateEvent | null>(null);

  // --- DELETE MODE STATE ---
  const [isDeleteMode, setIsDeleteMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  const [isDirty, setIsDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success'>('idle');
  const snapshotRef = useRef<any>(null);
  const activeMatchTimeoutRef = useRef<any>(null);
  
  const jsonContainerRef = useRef<HTMLDivElement>(null);
  const [isCopied, setIsCopied] = useState(false);

  const [variants, setVariants] = useState<VariantRegistry>({});

  // Search State
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMatches, setSearchMatches] = useState<string[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Structure Navigator State
  const [showStructure, setShowStructure] = useState(false);
  const [manualActiveMatch, setManualActiveMatch] = useState<string | null>(null);

  // --- SUPER-OPTIMIZED ZOOM (Direct DOM + RAF) ---
  const fontSizeRef = useRef(13);
  const fontSizeLabelRef = useRef<HTMLSpanElement>(null); 
  const rafRef = useRef<number | null>(null);

  const applyZoom = useCallback((newSize: number) => {
      // Hard clamp between 6px and 150px
      const size = Math.max(6, Math.min(150, newSize));
      fontSizeRef.current = size;
      
      // Direct DOM manipulation avoids Re-Rendering the entire tree
      if (jsonContainerRef.current) {
          jsonContainerRef.current.style.fontSize = `${size}px`;
      }
      // Update label directly
      if (fontSizeLabelRef.current) {
          fontSizeLabelRef.current.innerText = String(size);
      }
      
      // Persist lazily (optional, avoids thrashing)
      localStorage.setItem('jsonSyncEditor_fontSize_v2', String(size));
  }, []);

  // Optimized Wheel Handler for Fast Zoom
  useEffect(() => {
    const container = jsonContainerRef.current;
    if (!container) return;

    // Restore saved zoom
    const savedZoom = localStorage.getItem('jsonSyncEditor_fontSize_v2');
    if (savedZoom) applyZoom(parseInt(savedZoom));
    else applyZoom(13);

    const handleWheel = (e: WheelEvent) => {
        if (e.ctrlKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            
            // Debounce/Throttle via RequestAnimationFrame
            if (rafRef.current) {
                return; // Skip this frame if we are already scheduled to update
            }

            // High velocity zoom step
            const step = 6; 
            const direction = e.deltaY > 0 ? -step : step;
            const targetSize = fontSizeRef.current + direction;

            rafRef.current = requestAnimationFrame(() => {
                 applyZoom(targetSize);
                 rafRef.current = null;
            });
        }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
        container.removeEventListener('wheel', handleWheel);
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [applyZoom]);

  // Human Centered: Relative Time Helper
  const getRelativeTime = (timestamp?: number) => {
    if (!timestamp) return 'Never';
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return new Date(timestamp).toLocaleDateString();
  };
  
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
      const interval = setInterval(() => setNow(Date.now()), 60000);
      return () => clearInterval(interval);
  }, []);

  // --- Initialization & Persistence ---

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    let loadedItems = false;
    
    if (stored) {
      try {
        const parsedItems = JSON.parse(stored);
        setItems(parsedItems);
        loadedItems = true;
      } catch (e) {
        initializeDefault();
      }
    } else {
      initializeDefault();
    }

    const storedVariants = localStorage.getItem(VARIANTS_KEY);
    if (storedVariants) {
        try { setVariants(JSON.parse(storedVariants)); } catch(e) {}
    }

    const storedUI = localStorage.getItem(UI_STATE_KEY);
    if (storedUI) {
        try { 
            const parsedUI = JSON.parse(storedUI);
            if (parsedUI.openFolders) setOpenFolders(parsedUI.openFolders);
            if (typeof parsedUI.isSidebarOpen === 'boolean') setIsSidebarOpen(parsedUI.isSidebarOpen);
            if (typeof parsedUI.showStructure === 'boolean') setShowStructure(parsedUI.showStructure);
        } catch(e) {}
    }

    setIsLoaded(true);

    return () => {
        if (activeMatchTimeoutRef.current) clearTimeout(activeMatchTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, isLoaded]);

  useEffect(() => {
      if (!isLoaded) return;
      localStorage.setItem(VARIANTS_KEY, JSON.stringify(variants));
  }, [variants, isLoaded]);

  useEffect(() => {
      if (!isLoaded) return;
      const uiState = {
          activeId,
          openFolders,
          isSidebarOpen,
          showStructure
      };
      localStorage.setItem(UI_STATE_KEY, JSON.stringify(uiState));
  }, [activeId, openFolders, isSidebarOpen, showStructure, isLoaded]);


  useEffect(() => {
      if (activeId && items[activeId]) {
          document.title = `${items[activeId].name} • API JSON Tester`;
          setIsDirty(false);
          if (items[activeId].data !== undefined) {
              snapshotRef.current = JSON.parse(JSON.stringify(items[activeId].data));
          } else {
              snapshotRef.current = null;
          }
      } else {
          document.title = "API JSON Tester";
          snapshotRef.current = null;
          setIsDirty(false);
      }
      
      // Reset delete mode on file change
      setIsDeleteMode(false);
      setSelectedPaths(new Set());
  }, [activeId, items]); 

  // --- Structure Extraction Logic ---
  interface StructureNode {
      name: string;
      path: string;
      type: 'object' | 'array';
      count: number;
  }

  const activeItem = activeId ? items[activeId] : null;

  const structureNodes = useMemo(() => {
      if (!activeItem || !activeItem.data) return [];

      const extract = (data: any, path: string, acc: StructureNode[]) => {
          if (typeof data !== 'object' || data === null) return;
          
          const keys = Object.keys(data);
          const parentIsArray = Array.isArray(data);
          
          keys.forEach(key => {
              const val = data[key];
              if (typeof val === 'object' && val !== null) {
                  const isArray = Array.isArray(val);
                  const currentPath = parentIsArray ? `${path}[${key}]` : `${path}.${key}`;
                  const count = isArray ? val.length : Object.keys(val).length;

                  if (!parentIsArray) {
                      acc.push({
                          name: key,
                          path: currentPath,
                          type: isArray ? 'array' : 'object',
                          count: count
                      });
                      // STOP RECURSION HERE: Only show "Father" entities.
                  } else {
                      extract(val, currentPath, acc);
                  }
              }
          });
      };

      const nodes: StructureNode[] = [];
      extract(activeItem.data, 'root', nodes);
      return nodes;

  }, [activeItem?.data]);

  const handleNavigateToNode = (path: string) => {
      const matchId = `${path}::key`;
      
      if (activeMatchTimeoutRef.current) {
          clearTimeout(activeMatchTimeoutRef.current);
          activeMatchTimeoutRef.current = null;
      }

      setManualActiveMatch(null);
      
      setTimeout(() => {
          setManualActiveMatch(matchId);
          activeMatchTimeoutRef.current = setTimeout(() => {
              setManualActiveMatch(null);
          }, 1000);
      }, 10);
  };

  // --- Search Logic ---
  const findMatches = (data: any, term: string, path = 'root'): string[] => {
      if (!term.trim()) return [];
      let matches: string[] = [];
      const lowerTerm = term.toLowerCase();

      if (data && typeof data === 'object') {
          if (Array.isArray(data)) {
             data.forEach((item, index) => {
                 matches = matches.concat(findMatches(item, term, `${path}[${index}]`));
             });
          } else {
             Object.keys(data).forEach(key => {
                 const currentPath = `${path}.${key}`;
                 if (key.toLowerCase().includes(lowerTerm)) {
                     matches.push(`${currentPath}::key`);
                 }
                 matches = matches.concat(findMatches(data[key], term, currentPath));
             });
          }
      } else {
          if (String(data).toLowerCase().includes(lowerTerm)) {
              matches.push(`${path}::value`);
          }
      }
      return matches;
  };

  useEffect(() => {
      const activeItem = activeId ? items[activeId] : null;
      if (!activeItem || activeItem.data === undefined || !searchTerm) {
          setSearchMatches([]);
          setCurrentMatchIndex(0);
          return;
      }
      
      const results = findMatches(activeItem.data, searchTerm);
      setSearchMatches(results);
      setCurrentMatchIndex(0);
      
  }, [searchTerm, activeId, items]); 

  const handleNextMatch = () => {
      if (searchMatches.length === 0) return;
      setCurrentMatchIndex(prev => (prev + 1) % searchMatches.length);
  };

  const handlePrevMatch = () => {
      if (searchMatches.length === 0) return;
      setCurrentMatchIndex(prev => (prev - 1 + searchMatches.length) % searchMatches.length);
  };

  const toggleSearch = () => {
      setIsSearchOpen(prev => {
          const next = !prev;
          if (next) {
              setTimeout(() => searchInputRef.current?.focus(), 50);
          } else {
              setSearchTerm('');
          }
          return next;
      });
  };

  const initializeDefault = () => {
    const rootId = 'root';
    const defaultId = Date.now().toString();
    const defaultItem: FileSystemItem = {
      id: defaultId,
      name: "Welcome",
      type: 'file',
      parentId: rootId,
      data: JSON.parse(JSON.stringify(INITIAL_PAYLOAD)),
      source: JSON.stringify(INITIAL_PAYLOAD, null, 2),
      isValid: true,
      history: [JSON.parse(JSON.stringify(INITIAL_PAYLOAD))],
      historyIndex: 0,
      lastModified: Date.now(),
      rank: 1000,
    };
    setItems({ [defaultId]: defaultItem });
    // Force welcome screen on init by NOT setting activeId
    setActiveId(null);
  };

  const showToast = (message: string, type: ToastMessage['type'] = 'success') => {
    const id = Date.now().toString();
    setToasts(prev => {
        const next = [...prev, { id, message, type }];
        if (next.length > 3) return next.slice(next.length - 3);
        return next;
    });
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const handleAddVariant = useCallback((key: string, value: JsonValueType | JsonValueType[]) => {
    setVariants(prev => {
        const currentList = prev[key] || [];
        const rawValues = Array.isArray(value) ? value : [value];
        const uniqueValues = Array.from(new Set(rawValues));
        const toAdd = uniqueValues.filter(v => !currentList.some(existing => String(existing) === String(v)));
        if (toAdd.length === 0) return prev;
        return { ...prev, [key]: [...currentList, ...toAdd] };
    });
    const count = Array.isArray(value) ? value.length : 1;
    showToast(count > 1 ? `${count} variants processed` : `Variant added`);
  }, []);

  const handleRemoveVariant = useCallback((key: string, value: JsonValueType) => {
    setVariants(prev => {
        const currentList = prev[key] || [];
        const newList = currentList.filter(v => String(v) !== String(value));
        return { ...prev, [key]: newList };
    });
    showToast('Variant removed', 'info');
  }, []);

  const handleGetVariants = useCallback((key: string) => {
      return variants[key] || [];
  }, [variants]);

  // --- DELETE MODE LOGIC ---
  const handleToggleSelect = useCallback((path: string, data?: any) => {
      setSelectedPaths(prev => {
          const next = new Set<string>(prev);
          const isSelecting = !next.has(path);

          if (isSelecting) {
              // 1. Select the item itself
              next.add(path);
              
              // 2. Cascade Select: Add all descendants automatically
              if (data && typeof data === 'object') {
                  const childrenPaths = getRecursivePaths(data, path);
                  childrenPaths.forEach(p => next.add(p));
              }
          } else {
              // 1. Deselect the item itself
              next.delete(path);

              // 2. Cascade Deselect: Remove all descendants automatically
              if (data && typeof data === 'object') {
                  const childrenPaths = getRecursivePaths(data, path);
                  childrenPaths.forEach(p => next.delete(p));
              }

              // 3. Reverse Cascade: If we deselect a child, we must deselect the parents/ancestors
              // because if a parent remains checked, the bulk delete logic will nuke the parent
              // regardless of the child's state. To "keep" a child (by unchecking it), the parent
              // must not be marked for full deletion.
              
              const pathsToRemove: string[] = [];
              next.forEach(existingPath => {
                  if (path.startsWith(existingPath + '.') || path.startsWith(existingPath + '[')) {
                      pathsToRemove.push(existingPath);
                  }
              });
              pathsToRemove.forEach(p => next.delete(p));
          }

          return next;
      });
  }, []);

  const handleBulkDelete = useCallback(() => {
      setItems(prev => {
          if (!activeId || !prev[activeId] || selectedPaths.size === 0) return prev;
          const activeItem = prev[activeId];
          if (activeItem.data === undefined) return prev;

          const newData = immutableBulkDelete(activeItem.data, selectedPaths);

          const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
          newHistory.push(newData);
          if (newHistory.length > MAX_HISTORY) newHistory.shift();

          return {
              ...prev,
              [activeId]: {
                  ...activeItem,
                  data: newData,
                  source: JSON.stringify(newData, null, 2),
                  history: newHistory,
                  historyIndex: newHistory.length - 1,
                  lastModified: Date.now()
              }
          };
      });
      setIsDirty(true);
      showToast(`${selectedPaths.size} items deleted`, 'success');
      setSelectedPaths(new Set());
      setIsDeleteMode(false);
  }, [activeId, selectedPaths]);

  const handleToggleDeleteMode = () => {
      if (isDeleteMode) {
          // Cancel mode
          setIsDeleteMode(false);
          setSelectedPaths(new Set());
      } else {
          setIsDeleteMode(true);
      }
  };

  // --- Single Item Delete (From Structure View) ---
  const handleDelete = useCallback((path: string) => {
      setItems(prev => {
          if (!activeId || !prev[activeId]) return prev;
          const activeItem = prev[activeId];
          if (activeItem.data === undefined) return prev;

          const newData = immutableBulkDelete(activeItem.data, new Set([path]));
          
          const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
          newHistory.push(newData);
          if (newHistory.length > MAX_HISTORY) newHistory.shift();

          return {
              ...prev,
              [activeId]: {
                  ...activeItem,
                  data: newData,
                  source: JSON.stringify(newData, null, 2),
                  history: newHistory,
                  historyIndex: newHistory.length - 1,
                  lastModified: Date.now()
              }
          };
      });
      setIsDirty(true);
  }, [activeId]);


  const applyUpdate = useCallback((key: string, newValue: any, isSyncing: boolean, path: string) => {
    setItems(prev => {
        if (!activeId || !prev[activeId]) return prev;
        const activeItem = prev[activeId];
        if (activeItem.data === undefined) return prev;

        let newData;
        if (isSyncing) {
            newData = JSON.parse(JSON.stringify(activeItem.data));
            syncKeyAcrossObject(newData, key, newValue);
        } else {
            newData = immutableSet(activeItem.data, path, newValue);
        }

        const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
        newHistory.push(newData);
        if (newHistory.length > MAX_HISTORY) newHistory.shift();

        return {
            ...prev,
            [activeId]: {
                ...activeItem,
                data: newData,
                source: JSON.stringify(newData, null, 2),
                history: newHistory,
                historyIndex: newHistory.length - 1,
                lastModified: Date.now()
            }
        };
    });

    setLastUpdateEvent({ key, path, sync: isSyncing, timestamp: Date.now() });
    setIsDirty(true);
    showToast(isSyncing ? `Synced "${key}"` : `Updated`, isSyncing ? 'success' : 'info');
  }, [activeId]);

  const handleInitiateCreate = (type: NodeType) => {
    const newId = Date.now().toString();
    let parentId = 'root'; 
    if (activeId && items[activeId]) {
        if (items[activeId].type === 'folder') {
            parentId = activeId;
            setOpenFolders(prev => ({...prev, [activeId]: true}));
        } else {
            parentId = items[activeId].parentId;
        }
    }

    if (type === 'file') {
        setPendingParentId(parentId);
        setModalMode('create');
        setIsModalOpen(true);
    } else {
        const name = 'New Folder';
        const siblings = (Object.values(items) as FileSystemItem[]).filter(i => i.parentId === parentId);
        const maxRank = siblings.reduce((max, i) => Math.max(max, i.rank || 0), 0);
        
        const newItem: FileSystemItem = {
            id: newId,
            name,
            type: 'folder',
            parentId,
            lastModified: Date.now(),
            rank: maxRank + 100,
        };
        setItems(prev => ({ ...prev, [newId]: newItem }));
        showToast(`Created Folder`);
    }
  };

  const handleFinishCreateFile = (name: string, content: string) => {
      try {
          const parsed = JSON.parse(content);
          const newId = Date.now().toString();
          
          const siblings = (Object.values(items) as FileSystemItem[]).filter(i => i.parentId === pendingParentId);
          const maxRank = siblings.reduce((max, i) => Math.max(max, i.rank || 0), 0);

          const newItem: FileSystemItem = {
              id: newId,
              name: name || "Untitled Payload",
              type: 'file',
              parentId: pendingParentId,
              data: parsed,
              source: content,
              isValid: true,
              history: [parsed],
              historyIndex: 0,
              lastModified: Date.now(),
              rank: maxRank + 100,
          };

          setItems(prev => ({ ...prev, [newId]: newItem }));
          setActiveId(newId);
          setIsModalOpen(false);
          showToast(`Created file "${newItem.name}"`, 'success');

      } catch (e) {
          showToast('Invalid JSON Content', 'error');
      }
  };

  const handlePasteAndCreate = async () => {
      try {
          const text = await navigator.clipboard.readText();
          if (!text) return;
          setPendingParentId('root');
          handleFinishCreateFile('Imported from Clipboard', text);
      } catch (e) {
          showToast("Clipboard access denied. Use Ctrl+V in editor.", "error");
      }
  };

  const handleDeleteFile = (id: string) => {
    const newItems = { ...items };
    delete newItems[id];
    
    const deleteChildren = (parentId: string) => {
        Object.keys(newItems).forEach(k => {
            if (newItems[k] && newItems[k].parentId === parentId) {
                const childId = newItems[k].id;
                delete newItems[k];
                deleteChildren(childId);
            }
        });
    };
    deleteChildren(id);
    
    setItems(newItems);
    if (activeId === id || !newItems[activeId!]) setActiveId(null);
    showToast('Item deleted', 'warning');
  };

  const handleRename = (id: string, newName: string) => {
    setItems(prev => ({
        ...prev,
        [id]: { ...prev[id], name: newName }
    }));
  };
  
  const handleMove = (dragId: string, targetId: string, position: 'inside' | 'top' | 'bottom') => {
      if (dragId === targetId) return;
      
      let newParentId = targetId;
      let newRank = 0;

      if (position === 'inside') {
          let current = items[targetId];
          while (current && current.parentId !== 'root') {
              if (current.parentId === dragId) {
                  showToast("Cannot move a folder into its own child", 'error');
                  return;
              }
              current = items[current.parentId];
          }
          
          if (targetId === 'root') {
              newParentId = 'root';
          } else if (items[targetId] && items[targetId].type === 'file') {
              newParentId = items[targetId].parentId;
          } else {
              newParentId = targetId;
          }

          const siblings = (Object.values(items) as FileSystemItem[]).filter(i => i.parentId === newParentId);
          const maxRank = siblings.reduce((max, i) => Math.max(max, i.rank || 0), 0);
          newRank = maxRank + 100;
          
          // SECURITY: Auto-open the target folder so the file doesn't "disappear"
          if (newParentId !== 'root' && items[newParentId]?.type === 'folder') {
              setOpenFolders(prev => ({...prev, [newParentId]: true}));
          }

      } else {
          if (targetId === 'root') {
              newParentId = 'root';
              const siblings = (Object.values(items) as FileSystemItem[]).filter(i => i.parentId === 'root');
              const maxRank = siblings.reduce((max, i) => Math.max(max, i.rank || 0), 0);
              newRank = maxRank + 100;
          } else {
              const targetItem = items[targetId];
              newParentId = targetItem.parentId;
              const siblings = (Object.values(items) as FileSystemItem[])
                  .filter(i => i.parentId === newParentId && i.id !== dragId)
                  .sort((a, b) => (a.rank || 0) - (b.rank || 0));
              
              const targetIndex = siblings.findIndex(s => s.id === targetId);
              const targetRank = targetItem.rank || 0;
              
              if (position === 'top') {
                  if (targetIndex > 0) {
                      const prevRank = siblings[targetIndex - 1].rank || 0;
                      newRank = (prevRank + targetRank) / 2;
                  } else {
                      newRank = targetRank - 100;
                  }
              } else {
                  if (targetIndex < siblings.length - 1) {
                      const nextRank = siblings[targetIndex + 1].rank || 0;
                      newRank = (targetRank + nextRank) / 2;
                  } else {
                      newRank = targetRank + 100;
                  }
              }
          }
      }

      setItems(prev => ({
          ...prev,
          [dragId]: { 
              ...prev[dragId], 
              parentId: newParentId,
              rank: newRank
          }
      }));
      // Add visual confirmation
      showToast('Moved & Folder Opened', 'success');
  };

  const handleFolderViewDrop = (e: React.DragEvent) => {
      e.preventDefault();
      const dragId = e.dataTransfer.getData('application/json-sync-id');
      if (dragId && activeId) {
          handleMove(dragId, activeId, 'inside');
      }
  };

  const handleUndo = useCallback(() => {
    const item = activeId ? items[activeId] : null;
    if (!item || !item.history || (item.historyIndex ?? 0) <= 0) return;

    const newIndex = (item.historyIndex ?? 0) - 1;
    const previousData = item.history![newIndex];

    setItems(prev => ({
        ...prev,
        [item.id]: {
            ...item,
            data: JSON.parse(JSON.stringify(previousData)),
            source: JSON.stringify(previousData, null, 2),
            historyIndex: newIndex,
            lastModified: Date.now()
        }
    }));
    setIsDirty(true);
    showToast('Undo', 'info');
  }, [activeId, items]);

  const handleRedo = useCallback(() => {
    const item = activeId ? items[activeId] : null;
    if (!item || !item.history || (item.historyIndex ?? 0) >= item.history!.length - 1) return;

    const newIndex = (item.historyIndex ?? 0) + 1;
    const nextData = item.history![newIndex];

    setItems(prev => ({
        ...prev,
        [item.id]: {
            ...item,
            data: JSON.parse(JSON.stringify(nextData)),
            source: JSON.stringify(nextData, null, 2),
            historyIndex: newIndex,
            lastModified: Date.now() 
        }
    }));
    setIsDirty(true);
    showToast('Redo', 'info');
  }, [activeId, items]);

  const handleCopyPayload = useCallback(() => {
    const item = activeId ? items[activeId] : null;
    if (item && item.data !== undefined) {
        navigator.clipboard.writeText(JSON.stringify(item.data, null, 2));
        setIsCopied(true);
        showToast("Payload copied", "success");
        setTimeout(() => setIsCopied(false), 2000);
    }
  }, [activeId, items]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          setIsSearchOpen(true);
          setTimeout(() => searchInputRef.current?.focus(), 50);
          return;
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
          e.preventDefault();
          setIsShortcutsOpen(prev => !prev);
      }

      if (isSearchOpen) {
          if (e.key === 'Escape') {
              e.preventDefault();
              setIsSearchOpen(false);
              jsonContainerRef.current?.focus();
              return;
          }
          if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) handlePrevMatch();
              else handleNextMatch();
              return;
          }
      }

      if (target.matches('input, textarea') || target.isContentEditable) {
           return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? handleRedo() : handleUndo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
          const selection = window.getSelection();
          if (!selection || selection.toString().length === 0) {
              e.preventDefault();
              handleCopyPayload();
          }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, handleCopyPayload, isSearchOpen, searchMatches]);

  const handleManualSave = () => {
     if (activeId && items[activeId] && items[activeId].data !== undefined) {
         snapshotRef.current = JSON.parse(JSON.stringify(items[activeId].data));
         setIsDirty(false);
         setSaveStatus('success');
         setTimeout(() => setSaveStatus('idle'), 2000);
     }
  };

  const handleManualCancel = () => {
      if (activeId && items[activeId] && snapshotRef.current) {
         const restoredData = JSON.parse(JSON.stringify(snapshotRef.current));
         const activeItem = items[activeId];
         const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
         newHistory.push(restoredData);
         if (newHistory.length > MAX_HISTORY) newHistory.shift();
         
         setItems(prev => ({
            ...prev,
            [activeId]: {
                ...prev[activeId],
                data: restoredData,
                source: JSON.stringify(restoredData, null, 2),
                history: newHistory,
                historyIndex: newHistory.length - 1,
                lastModified: Date.now()
            }
         }));
         setIsDirty(false);
         showToast("Reverted", 'info');
      }
  };

  const canUndo = activeItem?.history && (activeItem.historyIndex || 0) > 0;
  const canRedo = activeItem?.history && (activeItem.historyIndex || 0) < (activeItem.history.length - 1);

  const effectiveActiveMatch = isSearchOpen && searchMatches.length > 0 
      ? searchMatches[currentMatchIndex] 
      : manualActiveMatch;

  const isTransient = !!manualActiveMatch && (!isSearchOpen || searchMatches.length === 0);

  return (
    <div className="flex flex-col h-screen bg-bgDark text-textMain font-sans overflow-hidden select-none relative">
      
      {/* --- CUSTOM TITLE BAR --- */}
      <div 
         className="h-[30px] w-full bg-[#000000] flex items-center justify-center border-b border-[#111] shrink-0 z-50 drag-region"
      >
          <span className="text-[10px] font-mono text-gray-600 opacity-60 tracking-widest pointer-events-none select-none">API JSON TESTER</span>
      </div>

      {/* --- Main Workspace --- */}
      <div className="flex-1 flex min-h-0 relative">

          {/* Toast Container */}
          <div className="fixed top-24 right-4 z-[90] flex flex-col gap-2 pointer-events-none">
            {toasts.map(toast => (
              <div 
                key={toast.id}
                className={`
                  px-4 py-2 rounded-lg shadow-2xl border flex items-center gap-2 animate-fade-in backdrop-blur-md pointer-events-auto
                  ${toast.type === 'success' ? 'bg-green-500/10 border-green-500/30 text-green-400' : ''}
                  ${toast.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-400' : ''}
                  ${toast.type === 'info' ? 'bg-blue-500/10 border-blue-500/30 text-blue-400' : ''}
                  ${toast.type === 'warning' ? 'bg-orange-500/10 border-orange-500/30 text-orange-400' : ''}
                `}
              >
                {toast.type === 'success' && <Check size={14} />}
                <span className="text-xs font-semibold">{toast.message}</span>
              </div>
            ))}
          </div>

          {/* Smooth Sidebar Transition Wrapper */}
          <div 
            className={`
                relative flex-shrink-0 bg-bgSurface border-r border-border transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1.0)] overflow-hidden
                ${isSidebarOpen ? 'w-56 opacity-100' : 'w-0 opacity-0 border-none'}
            `}
          >
              {/* Inner Fixed Width Container to prevent content squishing */}
              <div className="w-56 h-full absolute top-0 left-0">
                  <Sidebar 
                    items={items}
                    activeId={activeId}
                    onSelect={setActiveId}
                    onCreate={handleInitiateCreate}
                    onDelete={handleDeleteFile}
                    onRename={handleRename}
                    onMove={handleMove}
                    openFolders={openFolders}
                    onToggleFolder={(id) => setOpenFolders(prev => ({...prev, [id]: !prev[id]}))}
                  />
              </div>
          </div>

          {/* Content Area */}
          <main className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
            
            {/* Header - Only visible when active content exists */}
            {activeId && (
              <header className="h-12 border-b border-border flex items-center px-4 justify-between bg-bgSurface/80 backdrop-blur z-20 shrink-0">
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    className="p-1.5 hover:bg-bgHover rounded-md text-textMuted transition-colors"
                  >
                    {isSidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />}
                  </button>
                  
                  <>
                    <div className="h-4 w-px bg-border mx-2"></div>

                    <div className="flex items-center gap-1 relative">
                        <button 
                            onClick={handleUndo} 
                            disabled={!canUndo}
                            className={`p-1.5 rounded-md transition-colors ${canUndo ? 'text-textMain hover:bg-bgHover' : 'text-gray-700 cursor-not-allowed'}`}
                        >
                            <RotateCcw size={14} />
                        </button>
                        <button 
                            onClick={handleRedo} 
                            disabled={!canRedo}
                            className={`p-1.5 rounded-md transition-colors ${canRedo ? 'text-textMain hover:bg-bgHover' : 'text-gray-700 cursor-not-allowed'}`}
                        >
                            <RotateCw size={14} />
                        </button>
                    </div>
                  </>
                </div>

                <div className="flex items-center gap-1">
                    {activeItem && activeItem.lastModified && (
                    <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-gray-500 bg-bgDark/50 px-3 py-1 rounded-full border border-border/50 mr-2">
                        <Clock size={10} />
                        <span>Edited <span className="text-gray-300 font-medium">{getRelativeTime(activeItem.lastModified)}</span></span>
                    </div>
                    )}

                    <button
                        onClick={handleManualSave}
                        disabled={saveStatus === 'success'}
                        className={`
                            p-1.5 rounded-md transition-all duration-300 mr-2 flex items-center gap-1.5 border
                            ${saveStatus === 'success' 
                                ? 'bg-accent/20 text-accent border-accent/50 shadow-[0_0_15px_rgba(34,197,94,0.3)]' 
                                : isDirty 
                                    ? 'bg-accent/10 text-accent border-accent/20 hover:bg-accent/20' 
                                    : 'text-textMuted hover:bg-bgHover border-transparent'
                            }
                        `}
                    >
                        {saveStatus === 'success' ? (
                            <>
                                <Check size={14} className="animate-fade-in" />
                                <span className="text-[10px] font-bold animate-fade-in">SAVED</span>
                            </>
                        ) : (
                            <>
                                <Save size={14} className={isDirty ? "animate-pulse" : ""} />
                                {isDirty && <span className="text-[10px] font-bold">SAVE</span>}
                            </>
                        )}
                    </button>

                    {/* DELETE MODE TOGGLE - Replaces Lock */}
                    <button
                        onClick={handleToggleDeleteMode}
                        className={`p-1.5 rounded-md border transition-all mr-2 group ${
                            isDeleteMode 
                            ? 'bg-red-500/20 text-red-500 border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.2)]' 
                            : 'bg-transparent text-textMuted border-transparent hover:bg-bgHover hover:text-textMain'
                        }`}
                        title="Toggle Delete Selection Mode"
                    >
                        {isDeleteMode ? <CheckSquare size={14} /> : <Trash2 size={14} />}
                    </button>
                    
                    <button 
                        onClick={toggleSearch}
                        className={`p-1.5 rounded-md transition-all mr-2 ${isSearchOpen ? 'bg-white/10 text-white' : 'text-textMuted hover:bg-bgHover'}`}
                    >
                        <Search size={14} />
                    </button>

                    <button onClick={() => applyZoom(fontSizeRef.current - 6)} className="p-1.5 hover:bg-bgHover rounded text-textMuted"><ZoomOut size={14} /></button>
                    <span ref={fontSizeLabelRef} className="text-[10px] text-gray-600 font-mono w-6 text-center">13</span>
                    <button onClick={() => applyZoom(fontSizeRef.current + 6)} className="p-1.5 hover:bg-bgHover rounded text-textMuted"><ZoomIn size={14} /></button>
                    
                    <div className="h-4 w-px bg-border mx-2"></div>
                    
                    <button onClick={() => setExpandAllToken(Date.now())} className="p-1.5 hover:bg-bgHover rounded text-textMuted" title="Expand All"><Maximize2 size={14} /></button>
                    <button onClick={() => setExpandAllToken(-Date.now())} className="p-1.5 hover:bg-bgHover rounded text-textMuted" title="Collapse All"><Minimize2 size={14} /></button>
                    
                    <div className="h-4 w-px bg-border mx-2"></div>

                    <button 
                        onClick={handleCopyPayload}
                        className={`p-1.5 rounded-md transition-all border ml-1 ${
                            isCopied 
                            ? 'bg-accent/20 text-accent border-accent/30' 
                            : 'text-textMuted hover:text-textMain hover:bg-bgHover border-transparent'
                        }`}
                    >
                        {isCopied ? <Check size={14} /> : <Copy size={14} />}
                    </button>

                    <button 
                    onClick={() => {
                        if (activeItem && activeItem.data !== undefined) {
                            setModalMode('edit');
                            setIsModalOpen(true);
                        } else {
                            showToast("No content to edit", "info");
                        }
                    }}
                    className="p-1.5 bg-accent/10 hover:bg-accent/20 text-accent rounded-md transition-colors border border-accent/20 ml-2"
                    >
                    <Code size={14} />
                    </button>

                    <button 
                        onClick={() => setShowStructure(!showStructure)}
                        className={`p-1.5 rounded-md transition-all ml-2 border ${showStructure ? 'bg-accent/20 text-accent border-accent/30' : 'text-textMuted hover:bg-bgHover border-transparent'}`}
                    >
                        <Workflow size={14} />
                    </button>
                    
                    <button 
                        onClick={() => setIsShortcutsOpen(!isShortcutsOpen)}
                        className="p-1.5 hover:bg-bgHover rounded-md text-textMuted ml-2"
                    >
                        <HelpCircle size={14} />
                    </button>
                </div>
              </header>
            )}

            {/* Structure Navigator */}
            {showStructure && activeId && (
                <div className="absolute right-0 top-12 bottom-0 w-72 bg-bgDark/95 backdrop-blur-xl border-l border-border z-30 flex flex-col shadow-2xl animate-fade-in">
                    <div className="h-10 flex items-center justify-between px-4 border-b border-border/50">
                         <span className="text-[10px] font-bold text-textMuted uppercase tracking-widest">
                            Structure
                        </span>
                        <button 
                            onClick={() => setShowStructure(false)}
                            className="text-textMuted hover:text-textMain transition-colors"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
                         {structureNodes.length > 0 ? (
                            structureNodes.map((node, i) => (
                                <div 
                                    key={i}
                                    onClick={() => handleNavigateToNode(node.path)}
                                    className="group flex items-center justify-between py-1.5 px-3 rounded-md cursor-pointer hover:bg-white/5 transition-all duration-200 mb-0.5"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className={`shrink-0 text-textMuted group-hover:text-accent transition-colors`}>
                                            {node.type === 'array' ? <Layers size={13} /> : <Box size={13} />}
                                        </span>
                                        <span className="text-xs text-textMuted group-hover:text-textMain truncate transition-colors font-medium">
                                            {node.name}
                                        </span>
                                    </div>
                                    
                                    <div className="flex items-center gap-3">
                                        <span className="text-[9px] font-mono text-gray-700 group-hover:text-gray-500 transition-colors">
                                            {node.count}
                                        </span>
                                        {/* Quick Delete via Structure */}
                                        <button 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleDelete(node.path);
                                                showToast(`Removed ${node.name}`, 'info');
                                            }}
                                            className="opacity-0 group-hover:opacity-100 transition-all text-gray-600 hover:text-red-400"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="flex flex-col items-center justify-center h-32 opacity-20">
                                <span className="text-xs text-textMuted">No structure detected</span>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Search Widget */}
            {isSearchOpen && (
              <div className="absolute top-16 right-6 z-[80] animate-fade-in">
                <div className="flex items-center gap-1 bg-white/5 backdrop-blur-xl border border-white/10 p-1.5 rounded-full shadow-glass ring-1 ring-white/5">
                    <Search size={14} className="ml-2 text-white/50" />
                    <input 
                      ref={searchInputRef}
                      type="text"
                      placeholder="Find..."
                      className="bg-transparent border-none outline-none text-sm text-white w-40 px-2 placeholder-white/30 font-sans"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    <div className="flex items-center gap-1 pr-1">
                        <span className="text-[10px] text-white/30 font-mono px-1">
                            {searchMatches.length > 0 ? `${currentMatchIndex + 1}/${searchMatches.length}` : '0/0'}
                        </span>
                        <div className="h-3 w-px bg-white/10 mx-1"></div>
                        <button onClick={handlePrevMatch} className="p-1 hover:bg-white/10 rounded-full text-white/70 hover:text-white"><ChevronUp size={12} /></button>
                        <button onClick={handleNextMatch} className="p-1 hover:bg-white/10 rounded-full text-white/70 hover:text-white"><ChevronDown size={12} /></button>
                        <button onClick={toggleSearch} className="p-1 hover:bg-red-500/20 rounded-full text-white/50 hover:text-red-400 ml-1"><X size={12} /></button>
                    </div>
                </div>
              </div>
            )}

            {/* Shortcuts Modal */}
             {isShortcutsOpen && (
                <div className="absolute inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center animate-fade-in" onClick={() => setIsShortcutsOpen(false)}>
                    <div className="bg-bgSurface border border-border rounded-xl shadow-2xl p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
                        <h3 className="text-sm font-bold text-textMain mb-4 flex items-center gap-2">
                            <Command size={16} className="text-accent" /> Keyboard Shortcuts
                        </h3>
                        <div className="space-y-2">
                            {[
                                { k: 'Ctrl + Z', d: 'Undo' },
                                { k: 'Ctrl + Y', d: 'Redo' },
                                { k: 'Ctrl + F', d: 'Search' },
                                { k: 'Ctrl + C', d: 'Copy Payload' },
                                { k: 'Ctrl + /', d: 'Toggle Help' },
                                { k: 'Ctrl + Scroll', d: 'Zoom Editor' },
                            ].map((s, i) => (
                                <div key={i} className="flex justify-between items-center text-xs p-2 rounded hover:bg-bgHover">
                                    <span className="text-textMuted">{s.d}</span>
                                    <span className="font-mono bg-bgDark border border-border px-1.5 py-0.5 rounded text-gray-300">{s.k}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal for Raw Editor */}
            <RawEditorModal 
              isOpen={isModalOpen}
              initialValue={
                  modalMode === 'create' 
                  ? '' 
                  : (activeItem && activeItem.source ? activeItem.source : '')
              }
              initialName={modalMode === 'create' ? '' : activeItem?.name}
              isCreating={modalMode === 'create'}
              onClose={() => setIsModalOpen(false)}
              onSave={(val, name) => {
                  if (modalMode === 'create') handleFinishCreateFile(name || 'Untitled', val);
                  else if (activeId) {
                       try {
                           const parsed = JSON.parse(val);
                           applyUpdate('ROOT_OVERWRITE', parsed, false, 'root'); 
                           setIsModalOpen(false);
                       } catch(e) {
                           showToast("Invalid JSON", "error");
                       }
                  }
              }}
            />

            {/* JSON EDITOR AREA */}
            <div 
                ref={jsonContainerRef}
                className="flex-1 overflow-auto outline-none relative json-tree-root"
                tabIndex={0}
            >
              {activeId ? (
                 items[activeId]?.type === 'folder' ? (
                     <FolderStateView 
                        folderName={items[activeId].name} 
                        onCreateFile={() => handleInitiateCreate('file')}
                        onDropFile={handleFolderViewDrop}
                     />
                 ) :
                 items[activeId] && items[activeId].isValid ? (
                    <div className="py-4 min-w-max pb-40">
                        <JsonTree 
                            data={items[activeId].data} 
                            onUpdate={applyUpdate} 
                            expandAllToken={expandAllToken}
                            onAddVariant={handleAddVariant}
                            onRemoveVariant={handleRemoveVariant}
                            getVariants={handleGetVariants}
                            isDeleteMode={isDeleteMode}
                            onToggleSelect={handleToggleSelect}
                            selectedPaths={selectedPaths}
                            lastUpdateEvent={lastUpdateEvent}
                            searchTerm={searchTerm}
                            activeMatch={effectiveActiveMatch}
                            isTransient={isTransient}
                        />
                    </div>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-full text-textMuted gap-4">
                       <AlertTriangle size={32} className="text-red-500 opacity-50" />
                       <div className="text-center">
                           <p className="font-medium text-red-400">Invalid JSON Data</p>
                           <p className="text-xs opacity-50 mt-1">Please fix syntax in the Raw Editor.</p>
                       </div>
                       <button 
                           onClick={() => { setModalMode('edit'); setIsModalOpen(true); }}
                           className="bg-bgHover hover:bg-border text-textMain px-4 py-2 rounded text-xs transition-colors"
                       >
                           Open Editor
                       </button>
                    </div>
                 )
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-textMuted select-none pb-20 relative">
                    {/* Welcome Screen floating sidebar toggle if needed */}
                    {!isSidebarOpen && (
                         <button 
                            onClick={() => setIsSidebarOpen(true)}
                            className="absolute top-4 left-4 p-2 bg-bgHover rounded-md text-textMuted hover:text-white transition-colors"
                        >
                            <PanelLeft size={16} />
                        </button>
                    )}

                    <div className="scale-90 mb-4 hover:scale-100 transition-transform duration-500">
                        <InteractiveLogo />
                    </div>
                    
                    <h1 className="text-xl font-bold text-white tracking-tight mb-2 uppercase">Welcome to JSON API Tester PRO</h1>
                    <p className="text-xs text-gray-500 max-w-xs text-center leading-relaxed">
                        Advanced JSON visualization and editing environment.
                    </p>

                    {/* NEW WELCOME ACTIONS - PASTE REMOVED */}
                    <div className="flex gap-4 mt-8 mb-4 w-full max-w-sm justify-center">
                        <button 
                            onClick={() => {
                                setPendingParentId('root');
                                setModalMode('create');
                                setIsModalOpen(true);
                            }}
                            className="flex items-center gap-2 px-5 py-2.5 bg-accent text-black font-bold text-xs rounded-lg hover:bg-green-400 transition-all shadow-[0_0_20px_rgba(34,197,94,0.3)] hover:shadow-[0_0_30px_rgba(34,197,94,0.5)] transform hover:-translate-y-0.5"
                        >
                            <Plus size={14} strokeWidth={3} /> Create New Payload
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-8 w-full max-w-lg px-8">
                        {[
                            { icon: Search, label: 'Smart Search', desc: 'Deep dive with regex-like precision using', key: 'Ctrl+F' },
                            { icon: Workflow, label: 'Structure View', desc: 'Visualize complex nesting with the side panel.' },
                            { icon: MousePointer2, label: 'Content Actions', desc: 'Click lines to collapse. Hover keys to copy paths.' },
                            { icon: History, label: 'Time Travel', desc: 'Undo/Redo with', key: 'Ctrl+Z', suffix: 'anytime.' },
                        ].map((item, i) => (
                            <div key={i} className="bg-white/5 border border-white/5 p-4 rounded-xl hover:bg-white/10 transition-colors group cursor-default">
                                <div className="flex items-center gap-2 mb-2 text-gray-300 group-hover:text-white">
                                    <item.icon size={14} />
                                    <span className="text-xs font-bold">{item.label}</span>
                                </div>
                                <p className="text-[10px] text-gray-500 leading-relaxed">
                                    {item.desc} {item.key && <code className="bg-black/30 px-1 rounded text-gray-400 font-mono">{item.key}</code>} {item.suffix}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
              )}
            </div>
            
            {/* FLOATING DELETE BUTTON (Liquid Glass Red) - FIXED POSITION */}
            {isDeleteMode && selectedPaths.size > 0 && (
                <div className="fixed bottom-8 right-8 z-[100] animate-fade-in">
                    <button
                        onClick={handleBulkDelete}
                        className="
                            group flex items-center gap-3 px-6 py-3 rounded-xl 
                            bg-red-500/10 backdrop-blur-xl border border-red-500/30
                            hover:bg-red-500/20 hover:border-red-500/50 
                            shadow-[0_8px_32px_0_rgba(239,68,68,0.3)] 
                            transition-all duration-300 transform hover:scale-105 active:scale-95
                        "
                    >
                        <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                        </span>
                        <span className="font-bold text-red-100 text-sm tracking-wide">
                            DELETE {selectedPaths.size} ITEMS
                        </span>
                        <Trash2 size={18} className="text-red-400 group-hover:text-red-200 transition-colors" />
                    </button>
                </div>
            )}

          </main>
      </div>
    </div>
  );
}
