import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { JsonTree } from './components/JsonTree';
import { RawEditorModal } from './components/RawEditorModal';
import { FileSystemState, FileSystemItem, NodeType, JsonValueType, INITIAL_PAYLOAD, ToastMessage, VariantRegistry } from './types';
import { RotateCcw, RotateCw, Code, Copy, Check, PanelLeftClose, PanelLeft, ZoomIn, ZoomOut, Minimize2, Maximize2, Search, Lock, Unlock, X, Save } from 'lucide-react';

const STORAGE_KEY = 'jsonSyncEditor_v3';
const VARIANTS_KEY = 'jsonSyncEditor_variants';
const MAX_HISTORY = 20;

export function App() {
  const [items, setItems] = useState<FileSystemState>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  // New UI States
  const [fontSize, setFontSize] = useState(13);
  const [expandAllToken, setExpandAllToken] = useState<number>(0); // 0 = default, >0 expand, <0 collapse
  const [searchTerm, setSearchTerm] = useState('');
  
  // Lock / Delete Mode
  const [isLocked, setIsLocked] = useState(true);

  // Manual Save / Dirty State Logic
  const [isDirty, setIsDirty] = useState(false);
  const snapshotRef = useRef<any>(null);

  // Variants State
  const [variants, setVariants] = useState<VariantRegistry>({});

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setItems(JSON.parse(stored));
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
  }, []);

  useEffect(() => {
    if (Object.keys(items).length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  }, [items]);

  useEffect(() => {
      localStorage.setItem(VARIANTS_KEY, JSON.stringify(variants));
  }, [variants]);

  // Handle activeId change to reset dirty state and take snapshot
  useEffect(() => {
      if (activeId && items[activeId]) {
          // If we switch files, we reset the dirty state for the new file context
          // In a more complex app, we might prompt to save before switching.
          // Here we assume switching implicitly accepts or resets (resetting for safety).
          setIsDirty(false);
          snapshotRef.current = JSON.parse(JSON.stringify(items[activeId].data));
      } else {
          snapshotRef.current = null;
          setIsDirty(false);
      }
  }, [activeId]); // Dependent on activeId changing

  // Scroll to search match logic
  useEffect(() => {
    if (!searchTerm) return;
    
    // Wait for recursive expansion of the JSON Tree
    const timer = setTimeout(() => {
      const match = document.querySelector('.search-match');
      if (match) {
        match.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 500); // 500ms delay to ensure expansion is complete

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const initializeDefault = () => {
    const rootId = 'root';
    const defaultId = Date.now().toString();
    const defaultItem: FileSystemItem = {
      id: defaultId,
      name: "Example Payload",
      type: 'file',
      parentId: rootId,
      data: JSON.parse(JSON.stringify(INITIAL_PAYLOAD)),
      source: JSON.stringify(INITIAL_PAYLOAD, null, 2),
      isValid: true,
      history: [JSON.parse(JSON.stringify(INITIAL_PAYLOAD))],
      historyIndex: 0
    };
    setItems({ [defaultId]: defaultItem });
    setActiveId(defaultId);
  };

  const showToast = (message: string, type: ToastMessage['type'] = 'success') => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const getActiveItem = () => activeId ? items[activeId] : null;

  // --- Variant Logic ---
  const handleAddVariant = useCallback((key: string, value: JsonValueType) => {
    setVariants(prev => {
        const currentList = prev[key] || [];
        // Check duplication
        if (currentList.some(v => String(v) === String(value))) return prev;
        
        return {
            ...prev,
            [key]: [...currentList, value]
        };
    });
    showToast(`Variant added for "${key}"`);
  }, []);

  const handleGetVariants = useCallback((key: string) => {
      return variants[key] || [];
  }, [variants]);


  // --- Sync Logic ---
  const syncKeyAcrossObject = (obj: any, targetKey: string, newValue: JsonValueType) => {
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

  const setByPath = (obj: any, path: string, value: JsonValueType) => {
    const cleanPath = path.startsWith('root.') ? path.slice(5) : path;
    const parts = cleanPath.split(/[.\[\]]+/).filter(Boolean);
    
    let current = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const key = parts[i];
        if (current[key] === undefined) return;
        current = current[key];
    }
    const lastKey = parts[parts.length - 1];
    
    if (Array.isArray(current)) {
        current[parseInt(lastKey)] = value;
    } else {
        current[lastKey] = value;
    }
  };

  // --- Delete Logic ---
  const deleteByPath = (obj: any, path: string) => {
      // Remove 'root.' prefix if present
      const cleanPath = path.replace(/^root\.?/, '');
      if (!cleanPath) return obj; // Prevent deleting root

      const parts = cleanPath.split(/[.\[\]]+/).filter(Boolean);
      const targetKey = parts.pop();
      if (!targetKey) return obj;

      let current = obj;
      for (const key of parts) {
          if (current[key] === undefined) return obj; // Path broken
          current = current[key];
      }

      if (Array.isArray(current)) {
          const index = parseInt(targetKey, 10);
          if (!isNaN(index)) {
              current.splice(index, 1);
          }
      } else {
          delete current[targetKey];
      }
      return obj;
  };

  const handleDelete = useCallback((path: string) => {
      const activeItem = getActiveItem();
      if (!activeItem || isLocked) return;

      const newData = JSON.parse(JSON.stringify(activeItem.data));
      deleteByPath(newData, path);

      // Update state
      const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
      newHistory.push(newData);
      if (newHistory.length > MAX_HISTORY) newHistory.shift();
      const newIndex = newHistory.length - 1;

      setItems(prev => ({
          ...prev,
          [activeItem.id]: {
              ...activeItem,
              data: newData,
              source: JSON.stringify(newData, null, 2),
              history: newHistory,
              historyIndex: newIndex
          }
      }));
      setIsDirty(true);
  }, [activeId, items, isLocked]);


  const applyUpdate = useCallback((key: string, newValue: JsonValueType, isSyncing: boolean, path: string) => {
    const activeItem = getActiveItem();
    if (!activeItem) return;

    const newData = JSON.parse(JSON.stringify(activeItem.data));

    if (isSyncing) {
        syncKeyAcrossObject(newData, key, newValue);
        showToast(`Synced "${key}" everywhere.`, 'success');
    } else {
        setByPath(newData, path, newValue);
        showToast(`Updated "${key}" (Single).`, 'info');
    }

    const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
    newHistory.push(newData);
    
    if (newHistory.length > MAX_HISTORY) newHistory.shift();
    
    const newIndex = newHistory.length - 1;

    setItems(prev => ({
        ...prev,
        [activeItem.id]: {
            ...activeItem,
            data: newData,
            source: JSON.stringify(newData, null, 2),
            history: newHistory,
            historyIndex: newIndex
        }
    }));
    setIsDirty(true);
  }, [activeId, items]);

  const handleCreate = (type: NodeType) => {
    const newId = Date.now().toString();
    
    // Logic: If a folder is selected, create inside it. 
    // If a file is selected, create in the same folder as the file.
    // If nothing selected, create in root.
    let parentId = 'root'; 
    if (activeId && items[activeId]) {
        if (items[activeId].type === 'folder') {
            parentId = activeId;
        } else {
            parentId = items[activeId].parentId;
        }
    }

    const name = type === 'folder' ? 'New Folder' : 'New Payload';
    
    const newItem: FileSystemItem = {
      id: newId,
      name,
      type,
      parentId,
      data: type === 'file' ? JSON.parse(JSON.stringify(INITIAL_PAYLOAD)) : undefined,
      source: type === 'file' ? JSON.stringify(INITIAL_PAYLOAD, null, 2) : undefined,
      isValid: true,
      history: type === 'file' ? [JSON.parse(JSON.stringify(INITIAL_PAYLOAD))] : undefined,
      historyIndex: 0
    };

    setItems(prev => ({ ...prev, [newId]: newItem }));
    // Automatically select files, but just highlight folders
    if (type === 'file') {
        setActiveId(newId);
    } else {
        // Optional: Expand the folder we just created inside of
         setActiveId(newId);
    }
    showToast(`Created ${name}`);
  };

  const handleDeleteFile = (id: string) => {
    const newItems = { ...items };
    delete newItems[id];
    // Recursively delete children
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
  
  const handleMove = (dragId: string, targetId: string) => {
      if (dragId === targetId) return;
      
      // Prevent circular dependency (dragging parent into child)
      let current = items[targetId];
      while (current && current.parentId !== 'root') {
          if (current.parentId === dragId) {
              showToast("Cannot move a folder into its own child", 'error');
              return;
          }
          current = items[current.parentId];
      }
      
      let finalParentId = targetId;
      if (targetId !== 'root') {
          if (items[targetId].type === 'file') {
              finalParentId = items[targetId].parentId;
          }
      }

      setItems(prev => ({
          ...prev,
          [dragId]: { ...prev[dragId], parentId: finalParentId }
      }));
      showToast('Moved successfully', 'success');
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
            historyIndex: newIndex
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
            historyIndex: newIndex
        }
    }));
    setIsDirty(true);
    showToast('Redo', 'info');
  }, [activeId, items]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip if typing in an input field
      const target = e.target as HTMLElement;
      if (target.matches('input, textarea') || target.isContentEditable) return;

      // Undo: Ctrl+Z or Cmd+Z
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
            handleRedo();
        } else {
            handleUndo();
        }
      }
      
      // Redo: Ctrl+Y
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  // --- Manual Save / Cancel Logic ---
  const handleManualSave = () => {
     if (activeId && items[activeId]) {
         // Update the snapshot to match current data
         snapshotRef.current = JSON.parse(JSON.stringify(items[activeId].data));
         setIsDirty(false);
         showToast("Changes Saved", 'success');
     }
  };

  const handleManualCancel = () => {
      if (activeId && items[activeId] && snapshotRef.current) {
         const restoredData = JSON.parse(JSON.stringify(snapshotRef.current));
         
         // We also need to add this "revert" to history to keep it linear, or just hard reset?
         // User expects "Cancel" to mean "Discard unsaved changes". So hard reset data to snapshot.
         
         // Optionally preserve history? If we discard, we might break the undo chain or we treat "Discard" as a new step.
         // Let's treat it as a hard reset for now.
         
         setItems(prev => ({
             ...prev,
             [activeId]: {
                 ...prev[activeId],
                 data: restoredData,
                 source: JSON.stringify(restoredData, null, 2),
                 // We don't reset history, but we append the 'revert' state so user can undo the cancel? 
                 // Or we truly discard. The prompt implies a SAP-like behavior: Cancel means discard changes.
                 // So we keep history as is? Or we just update data.
                 // For simplicity, let's just update data and keep history pointer as is (visual glitch potential)
                 // Better: Add this reset as a new history entry.
             }
         }));
         
         // Actually, to fully "Discard", we should probably revert history to the point of snapshot? 
         // Too complex. Let's just push the snapshot state as the new state.
         
         // Re-use update logic without sync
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
                historyIndex: newHistory.length - 1
            }
         }));

         setIsDirty(false);
         showToast("Changes Discarded", 'info');
      }
  };

  const activeItem = getActiveItem();

  return (
    <div className="flex h-screen bg-bgDark text-textMain font-sans overflow-hidden select-none">
      
      {/* Toast Container */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map(toast => (
          <div 
            key={toast.id}
            className={`
              px-4 py-2 rounded-lg shadow-2xl border flex items-center gap-2 animate-fade-in backdrop-blur-md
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

      {/* Sidebar */}
      {isSidebarOpen && (
        <Sidebar 
          items={items}
          activeId={activeId}
          onSelect={setActiveId}
          onCreate={handleCreate}
          onDelete={handleDeleteFile}
          onRename={handleRename}
          onMove={handleMove}
        />
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 relative">
        
        {/* Top Bar */}
        <header className="h-12 border-b border-border flex items-center px-4 justify-between bg-bgSurface/80 backdrop-blur z-10 shrink-0">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 hover:bg-bgHover rounded-md text-textMuted transition-colors"
            >
              {isSidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />}
            </button>
            
            {/* Search Bar */}
            <div className="relative group ml-2">
                <div className="absolute inset-y-0 left-0 flex items-center pl-2 pointer-events-none">
                    <Search size={12} className="text-gray-600 group-focus-within:text-accent transition-colors" />
                </div>
                <input 
                    type="text" 
                    placeholder="Search keys or values..." 
                    className="bg-bgDark border border-border rounded-full py-1 pl-8 pr-3 text-xs focus:outline-none focus:border-accent w-48 transition-all focus:w-64"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value.toLowerCase())}
                />
            </div>
            
            <div className="h-4 w-px bg-border mx-2"></div>
            
            {/* Lock / Unlock Toggle (Icon Only) */}
            <button
                onClick={() => setIsLocked(!isLocked)}
                className={`p-1.5 rounded-md border transition-all ${
                    isLocked 
                    ? 'bg-transparent text-gray-500 border-transparent hover:bg-bgHover' 
                    : 'bg-red-500/10 text-red-500 border-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.2)]'
                }`}
                title={isLocked ? "Unlock to delete lines" : "Delete mode active"}
            >
                {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => setFontSize(Math.max(10, fontSize - 1))} className="p-1.5 hover:bg-bgHover rounded text-textMuted"><ZoomOut size={14} /></button>
            <span className="text-[10px] text-gray-600 font-mono w-6 text-center">{fontSize}</span>
            <button onClick={() => setFontSize(Math.min(24, fontSize + 1))} className="p-1.5 hover:bg-bgHover rounded text-textMuted"><ZoomIn size={14} /></button>
            
            <div className="h-4 w-px bg-border mx-2"></div>
            
            <button onClick={() => setExpandAllToken(Date.now())} className="p-1.5 hover:bg-bgHover rounded text-textMuted" title="Expand All"><Maximize2 size={14} /></button>
            <button onClick={() => setExpandAllToken(-Date.now())} className="p-1.5 hover:bg-bgHover rounded text-textMuted" title="Collapse All"><Minimize2 size={14} /></button>
            
            <div className="h-4 w-px bg-border mx-2"></div>

            {/* Source Button (Icon Only) */}
            <button 
              onClick={() => setIsModalOpen(true)}
              className="p-1.5 bg-accent/10 hover:bg-accent/20 text-accent rounded-md transition-colors border border-accent/20 ml-2"
              title="View Source"
            >
              <Code size={14} />
            </button>
          </div>
        </header>

        {/* JSON Editor Area */}
        <div 
            className="flex-1 overflow-auto bg-bgDark relative custom-scrollbar json-tree-root" 
            style={{ fontSize: `${fontSize}px` }}
        >
          {activeItem ? (
            <div className="py-4 pr-4 pb-20">
              <JsonTree 
                data={activeItem.data} 
                onUpdate={applyUpdate}
                path="root"
                expandAllToken={expandAllToken}
                searchTerm={searchTerm}
                isRoot={true}
                onAddVariant={handleAddVariant}
                getVariants={handleGetVariants}
                isDeleteMode={!isLocked}
                onDelete={handleDelete}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-textMuted opacity-50">
              <div className="w-16 h-16 rounded-2xl bg-bgHover flex items-center justify-center mb-4 border border-border">
                <Code size={32} className="opacity-50" />
              </div>
              <p className="text-sm font-medium">No file selected</p>
              <p className="text-xs mt-1">Select or create a file to start editing</p>
            </div>
          )}
        </div>

        {/* Floating Save Bar (Dirty State) */}
        {isDirty && (
            <div className="absolute bottom-6 right-6 flex items-center gap-3 bg-bgSurface border border-border p-2 rounded-xl shadow-2xl animate-fade-in z-40">
                <span className="text-[10px] text-orange-400 font-bold uppercase tracking-wider px-2">Unsaved Changes</span>
                <button 
                    onClick={handleManualCancel}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bgHover hover:bg-[#2a2a2a] text-xs font-medium text-gray-300 transition-colors"
                >
                    <X size={12} /> Cancel
                </button>
                <button 
                    onClick={handleManualSave}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:bg-green-400 transition-colors shadow-lg shadow-green-500/20"
                >
                    <Save size={12} /> Save
                </button>
            </div>
        )}

      </main>

      <RawEditorModal 
        isOpen={isModalOpen}
        initialValue={activeItem?.source || ''}
        onClose={() => setIsModalOpen(false)}
        onSave={(newValue) => {
           if (activeItem) {
               try {
                   const parsed = JSON.parse(newValue);
                   const newHistory = activeItem.history ? activeItem.history.slice(0, (activeItem.historyIndex || 0) + 1) : [];
                   newHistory.push(parsed);
                   if (newHistory.length > MAX_HISTORY) newHistory.shift();

                   setItems(prev => ({
                       ...prev,
                       [activeItem.id]: {
                           ...activeItem,
                           data: parsed,
                           source: newValue, // Keep formatting
                           history: newHistory,
                           historyIndex: newHistory.length - 1
                       }
                   }));
                   setIsModalOpen(false);
                   setIsDirty(true); 
                   showToast('Source updated');
               } catch (e) {
                   showToast('Invalid JSON', 'error');
               }
           }
        }}
      />
    </div>
  );
}