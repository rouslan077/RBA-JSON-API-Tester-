import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { JsonValueType, UpdateEvent } from '../types';
import { List, Plus, Check, Save, Calendar, ExternalLink, Trash2 } from 'lucide-react';

interface JsonValueProps {
  value: JsonValueType;
  objKey: string;
  onUpdate: (key: string, newValue: JsonValueType, isSyncing: boolean, path: string) => void;
  path: string;
  onAddVariant: (key: string, value: JsonValueType | JsonValueType[]) => void;
  onRemoveVariant: (key: string, value: JsonValueType) => void;
  getVariants: (key: string) => JsonValueType[];
  isDeleteMode?: boolean;
  lastUpdateEvent?: UpdateEvent | null;
  searchTerm?: string;
  activeMatch?: string | null; // e.g., "root.Product::value"
  isTransient?: boolean;
}

export const JsonValue = React.memo(({ 
    value, 
    objKey, 
    onUpdate, 
    path, 
    onAddVariant, 
    onRemoveVariant,
    getVariants, 
    isDeleteMode, 
    lastUpdateEvent,
    searchTerm,
    activeMatch,
    isTransient
}: JsonValueProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState<string>(String(value));
  const [isSyncing, setIsSyncing] = useState(false);
  
  // Highlight State for Updates
  const [isHighlighted, setIsHighlighted] = useState(false);
  
  // Menus State
  const [showVariants, setShowVariants] = useState(false);
  const [newVariantInput, setNewVariantInput] = useState('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved'>('idle');

  // Menu Positioning State
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 200, opacity: 0 });

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLSpanElement>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Ref to hold the latest handleFinishEditing function to avoid stale closures in event listeners
  const handleFinishRef = useRef<(force?: boolean) => void>(() => {});

  const knownVariants = getVariants(objKey);

  // --- Scroll to View Logic (Search) ---
  const myMatchId = `${path}::value`;
  const isSearchActive = activeMatch === myMatchId;

  useEffect(() => {
    if (isSearchActive && valueRef.current) {
        valueRef.current.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest'
        });
    }
  }, [isSearchActive]);

  // --- Smart Human Data Detection ---
  const humanMeta = useMemo(() => {
    if (value === null) return null;
    const str = String(value);

    // 1. Color (Hex)
    if (typeof value === 'string' && /^#([0-9A-F]{3}){1,2}$/i.test(str)) {
        return { type: 'color', val: str };
    }

    // 2. URL
    if (typeof value === 'string' && (str.startsWith('http://') || str.startsWith('https://'))) {
        return { type: 'url', val: str };
    }

    // 3. Timestamp (Likely Milliseconds between 2000 and 2100)
    if (typeof value === 'number' && value > 946684800000 && value < 4102444800000) {
        try {
            const date = new Date(value);
            return { 
                type: 'date', 
                val: date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) 
            };
        } catch(e) {}
    }
    
    // 4. Timestamp (Seconds - heuristic)
    if (typeof value === 'number' && value > 946684800 && value < 4102444800) {
         try {
            const date = new Date(value * 1000);
            return { 
                type: 'date', 
                val: date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) 
            };
        } catch(e) {}
    }

    return null;
  }, [value]);


  // --- Smart Variants Logic ---
  const displayVariants = useMemo(() => {
    const smart: JsonValueType[] = [];
    
    // Boolean Toggle
    if (typeof value === 'boolean') {
        smart.push(!value);
    }
    // String Toggle (FR <-> EN)
    else if (typeof value === 'string') {
        if (value === 'FR') smart.push('EN');
        else if (value === 'EN') smart.push('FR');
        else if (value === 'fr') smart.push('en');
        else if (value === 'en') smart.push('fr');
    }

    // Combine Smart + Known (Deduplicated)
    const combined = [...smart, ...knownVariants];
    // Filter out duplicates
    const unique = combined.filter((v, index, self) => 
        index === self.findIndex((t) => String(t) === String(v))
    );

    // Filter by newVariantInput (Search/Filter capability)
    if (newVariantInput.trim()) {
        const search = newVariantInput.toLowerCase();
        return unique.filter(v => String(v).toLowerCase().includes(search));
    }
    
    return unique;
  }, [value, knownVariants, newVariantInput]);

  // Clear filter when menu closes
  useEffect(() => {
      if (!showVariants) {
          setNewVariantInput('');
      }
  }, [showVariants]);


  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  // Handle Update Flash Effect
  useEffect(() => {
    if (!lastUpdateEvent) return;
    
    // Check if this component is the one that should be highlighted
    const shouldHighlight = lastUpdateEvent.sync 
       ? lastUpdateEvent.key === objKey 
       : lastUpdateEvent.path === path;
       
    if (shouldHighlight) {
       setIsHighlighted(true);
       const t = setTimeout(() => setIsHighlighted(false), 400);
       return () => clearTimeout(t);
    }
  }, [lastUpdateEvent, objKey, path]);

  const handleStartEditing = (e: React.MouseEvent) => {
    if (isDeleteMode) return;

    // Load Sync Preference
    const storedPref = localStorage.getItem('jsonSyncEditor_sync_pref');
    if (storedPref !== null) {
        setIsSyncing(storedPref === 'true');
    } else {
        setIsSyncing(false); // Default OFF
    }

    e.stopPropagation();
    
    // Explicitly handle null/empty for editing
    if (value === null) setInputValue("null");
    else if (value === "") setInputValue('""');
    else setInputValue(String(value));

    setIsEditing(true);

    if (typeof value === 'boolean') {
        setShowVariants(true);
    }
    
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select(); // Select all for quick overwrite
      }
    }, 0);
  };

  const parseValue = (val: string): JsonValueType => {
    const trimmed = val.trim();
    if (trimmed === '""') return ""; // Explicit empty string input

    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || 
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
    }

    if (trimmed.toLowerCase() === 'true') return true;
    if (trimmed.toLowerCase() === 'false') return false;
    if (trimmed.toLowerCase() === 'null') return null;
    if (trimmed === '') return ""; // Empty input becomes empty string

    const num = Number(trimmed);
    if (!isNaN(num)) {
        if (String(num) === trimmed) {
            return num;
        }
    }
    return trimmed;
  };

  const handleFinishEditing = (force = false) => {
    if (showVariants && !force) return;

    const trimmed = inputValue.trim();
    const parsedValue = parseValue(trimmed);
    
    if (parsedValue !== value) {
      onUpdate(objKey, parsedValue, isSyncing, path);
    }
    
    setIsEditing(false);
    setShowVariants(false);
  };
  
  // Update the ref whenever handleFinishEditing changes (due to closure scope)
  useEffect(() => {
      handleFinishRef.current = handleFinishEditing;
  });

  // Global Click Outside Handler
  useEffect(() => {
      if (isEditing) {
          const handleClickOutside = (e: MouseEvent) => {
              const target = e.target as Node;
              const isContainer = containerRef.current?.contains(target);
              const isMenu = menuRef.current?.contains(target);

              // If click is not inside the container AND not inside the menu, close everything.
              if (!isContainer && !isMenu) {
                  handleFinishRef.current(true);
              }
          };
          
          document.addEventListener('mousedown', handleClickOutside);
          return () => {
              document.removeEventListener('mousedown', handleClickOutside);
          };
      }
  }, [isEditing]);

  // Update menu position when shown or scrolled
  const updateMenuPosition = () => {
      if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const windowHeight = window.innerHeight;
          const menuHeight = 250; // approximate max height
          
          let top = rect.bottom + 4;
          // Flip up if near bottom
          if (top + menuHeight > windowHeight) {
              top = rect.top - menuHeight - 4;
          }

          setMenuPos({
              top: top,
              left: rect.left,
              width: Math.max(250, rect.width),
              opacity: 1
          });
      }
  };

  useEffect(() => {
    if (showVariants) {
        updateMenuPosition();
        window.addEventListener('scroll', updateMenuPosition, true);
        window.addEventListener('resize', updateMenuPosition);
        return () => {
            window.removeEventListener('scroll', updateMenuPosition, true);
            window.removeEventListener('resize', updateMenuPosition);
        };
    } else {
        setMenuPos(prev => ({ ...prev, opacity: 0 }));
    }
  }, [showVariants]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleFinishEditing(true); 
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (showVariants) {
          setShowVariants(false);
          inputRef.current?.focus();
      } else {
          setInputValue(String(value));
          setIsEditing(false);
      }
    } else if (e.key === 'ArrowDown') {
        if (!showVariants) {
            e.preventDefault();
            setShowVariants(true);
        }
    }
  };

  const handleSelectVariant = (v: JsonValueType) => {
    const newVal = String(v);
    setInputValue(newVal);
    setShowVariants(false);
    if (inputRef.current) {
        inputRef.current.value = newVal;
        inputRef.current.focus();
    }
  };

  const handleAddCustomVariant = (e?: React.MouseEvent | React.KeyboardEvent) => {
      if (e) e.stopPropagation();
      const trimmed = newVariantInput.trim();
      if (!trimmed) return;
      const val = parseValue(trimmed);
      onAddVariant(objKey, val);
      setNewVariantInput('');
  };

  const handlePasteVariants = (e: React.ClipboardEvent<HTMLInputElement>) => {
      const text = e.clipboardData.getData('text');
      if (!text) return;

      // Handle bulk paste (newlines or excel columns)
      if (text.includes('\n') || text.includes('\r')) {
          e.preventDefault();
          e.stopPropagation();

          // Split by newline and filter empty
          const rawLines = text.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
          if (rawLines.length === 0) return;

          const parsedValues = rawLines.map(line => parseValue(line));
          
          onAddVariant(objKey, parsedValues);
          setNewVariantInput('');
      }
  };

  const handleAddCurrentAsVariant = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const val = parseValue(inputValue);
    onAddVariant(objKey, val);
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus('idle'), 1500);
    if (inputRef.current) inputRef.current.focus();
  };

  // --- Search Highlighting Renderer ---
  const renderValue = () => {
    // Explicit renderings for null and empty
    if (value === "") {
        return <span className="text-gray-500 font-mono px-0.5 opacity-80 select-none">""</span>;
    }
    if (value === null) {
        return <span className="text-gray-500 italic font-mono px-0.5 opacity-80">null</span>;
    }

    const strVal = String(value);

    // Priority 1: Exact Active Match (Navigation/Structure)
    if (isSearchActive) {
         return (
            <mark className={`search-highlight active ${isTransient ? 'flash' : ''}`}>
                {strVal}
            </mark>
         );
    }
    
    // Priority 2: Text Search Match
    if (!searchTerm || !strVal.toLowerCase().includes(searchTerm.toLowerCase())) {
        return strVal;
    }

    const parts = strVal.split(new RegExp(`(${searchTerm})`, 'gi'));
    return (
        <>
            {parts.map((part, i) => 
                part.toLowerCase() === searchTerm.toLowerCase() ? (
                    <mark key={i} className="search-highlight">
                        {part}
                    </mark>
                ) : (
                    <span key={i}>{part}</span>
                )
            )}
        </>
    );
  };


  if (isEditing) {
    return (
      <span ref={containerRef} className="inline-flex items-center gap-1 bg-bgSurface p-1 rounded-md shadow-2xl border border-accent ring-1 ring-accent/20 ml-1 z-[50] relative align-top">
        <input
          ref={inputRef}
          className={`bg-transparent text-white px-2 py-0.5 font-mono text-sm focus:outline-none ${typeof value === 'boolean' ? 'cursor-pointer select-none opacity-90' : ''}`}
          style={{ width: `${Math.max(5, inputValue.length + 2)}ch`, maxWidth: '80vw' }}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoComplete="off"
          readOnly={typeof value === 'boolean'}
          onClick={(e) => {
              if (typeof value === 'boolean') {
                  if (!showVariants) setShowVariants(true);
              }
          }}
        />
        
        {/* Controls Container */}
        <div className="flex items-center gap-1 h-6 shrink-0 border-l border-border pl-1 ml-1">
            <button 
              onClick={(e) => {
                  e.stopPropagation();
                  setShowVariants(!showVariants);
              }}
              className={`p-1 rounded hover:bg-bgHover transition-colors ${showVariants || displayVariants.length > 0 ? 'text-accent bg-accent/10' : 'text-gray-500 hover:text-accent'}`}
              title="Show variants (Ctrl+V to paste multiple)"
            >
                <List size={12} />
            </button>

            {/* --- Variants Menu (Portal) --- */}
            {showVariants && createPortal(
                <div 
                    ref={menuRef}
                    style={{ 
                        top: menuPos.top, 
                        left: menuPos.left,
                        minWidth: menuPos.width,
                        opacity: menuPos.opacity,
                    }}
                    className="fixed flex flex-col bg-[#111] border border-border shadow-2xl rounded-lg overflow-hidden z-[9999] transition-opacity duration-100 font-sans"
                    onMouseDown={(e) => e.stopPropagation()} 
                >
                    {typeof value !== 'boolean' && (
                        <div className="p-2 bg-black/40 border-b border-border/50">
                            <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 flex justify-between items-center h-5">
                                <span>Suggestions</span>
                                <button 
                                    type="button"
                                    onClick={handleAddCurrentAsVariant}
                                    onMouseDown={(e) => e.preventDefault()}
                                    className={`text-xs flex items-center gap-1 transition-all duration-200 
                                        ${saveStatus === 'saved' ? 'text-green-400 font-bold' : 'text-accent hover:underline opacity-70 hover:opacity-100'}
                                    `}
                                >
                                    {saveStatus === 'saved' ? <><Check size={10} /> Saved!</> : <><Save size={10} /> Save Current</>}
                                </button>
                            </div>
                            <div className="flex items-center gap-1 bg-bgDark border border-border/50 rounded overflow-hidden focus-within:border-accent/50 transition-colors">
                                <input 
                                    type="text" 
                                    className="w-full bg-transparent text-xs text-white px-2 py-1.5 focus:outline-none font-mono placeholder-gray-600"
                                    placeholder="Filter or Paste (Ctrl+V)..."
                                    value={newVariantInput}
                                    onChange={(e) => setNewVariantInput(e.target.value)}
                                    onPaste={handlePasteVariants}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') { e.stopPropagation(); handleAddCustomVariant(); }
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    autoFocus
                                />
                                <button onClick={handleAddCustomVariant} className="p-1.5 hover:bg-accent hover:text-black text-gray-400 transition-colors"><Plus size={12} /></button>
                            </div>
                        </div>
                    )}
                    <div className="max-h-[200px] overflow-y-auto custom-scrollbar bg-[#111]">
                        {displayVariants.length > 0 ? (
                            displayVariants.map((v, i) => {
                                const isCustom = knownVariants.some(kv => String(kv) === String(v));
                                return (
                                <div key={i} className="flex items-center group/variant border-b border-white/5 last:border-0 hover:bg-white/10 transition-colors">
                                    <button
                                        onClick={(e) => { 
                                            e.stopPropagation(); 
                                            handleSelectVariant(v); 
                                        }}
                                        className="flex-1 text-left px-3 py-2 text-xs font-mono text-gray-300 hover:text-white"
                                    >
                                        <span className="truncate pr-2">{String(v)}</span>
                                    </button>
                                    {isCustom && (
                                        <button 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                e.preventDefault();
                                                onRemoveVariant(objKey, v);
                                            }}
                                            className="p-2 text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-all z-10"
                                            title="Remove suggestion"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    )}
                                </div>
                                );
                            })
                        ) : (
                            <div className="p-4 text-center text-[10px] text-gray-500 italic">
                                {newVariantInput ? 'No matches found' : 'No suggestions available'}
                                <br/>
                                <span className="opacity-50">Type to add or Ctrl+V to paste list</span>
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            <div className="h-4 w-px bg-border mx-1"></div>
            <label 
                className="flex items-center cursor-pointer select-none pr-1 group" 
                onMouseDown={(e) => e.preventDefault()} 
            >
              <div className="relative flex items-center">
                <input
                  type="checkbox"
                  className="peer appearance-none w-3.5 h-3.5 border border-gray-600 rounded bg-bgDark checked:bg-accent checked:border-accent transition-colors"
                  checked={isSyncing}
                  onChange={(e) => {
                      const val = e.target.checked;
                      setIsSyncing(val);
                      localStorage.setItem('jsonSyncEditor_sync_pref', String(val));
                  }}
                />
                <svg className="absolute w-2.5 h-2.5 text-black left-0.5 opacity-0 peer-checked:opacity-100 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </label>
        </div>
      </span>
    );
  }

  // --- Cyber-Minimalist High-Tech Palette ---
  
  let colorClass = 'text-[#4ade80]'; 
  
  if (value === null) colorClass = 'text-gray-500 italic'; 
  else if (value === true) colorClass = 'text-[#15803d] font-semibold'; 
  else if (value === false) colorClass = 'text-[#fb923c] font-semibold';
  else if (typeof value === 'boolean') colorClass = 'text-[#fb923c] font-semibold';
  else if (typeof value === 'number') colorClass = 'text-[#22d3ee]';
  else if (value === "") colorClass = 'text-gray-500'; 

  const highlightClass = isHighlighted 
    ? 'bg-accent/50 text-white shadow-[0_0_10px_rgba(34,197,94,0.5)] ring-1 ring-accent scale-105 z-10 font-bold' 
    : `${colorClass} hover:bg-white/5 border-transparent hover:border-gray-700`;
  
  const strVal = String(value);
  const isLong = typeof value === 'string' && strVal.length > 60;
  
  return (
    <span className="group/value relative inline-flex items-center">
        <span 
          ref={valueRef}
          onClick={handleStartEditing}
          className={`${highlightClass} cursor-pointer rounded px-1 -mx-1 transition-all duration-300 border-b inline-block align-top break-all whitespace-pre-wrap`}
          title={isDeleteMode ? "Click line to delete" : "Click to edit"}
        >
           {isLong && !isEditing 
              ? (typeof value === 'string' ? renderValue() : String(value)) 
              : renderValue()
           }
        </span>

        {/* --- 10M Euro Micro-Interactions --- */}
        {!isEditing && !isDeleteMode && (
            <span className="inline-flex items-center gap-2 ml-2 align-middle select-none">
                
                {/* Smart Metadata Badges - Always visible if detected, refined look */}
                
                {humanMeta?.type === 'color' && (
                    <span 
                        className="w-3.5 h-3.5 rounded-full border border-white/20 shadow-sm cursor-help hover:scale-110 transition-transform"
                        style={{ backgroundColor: humanMeta.val }}
                        title={`Color: ${humanMeta.val}`}
                    ></span>
                )}

                {humanMeta?.type === 'date' && (
                    <span className="flex items-center gap-1 text-[9px] font-medium tracking-tight text-gray-400 bg-white/5 px-2 py-0.5 rounded-full border border-white/5 hover:border-accent/30 hover:text-accent transition-colors cursor-default">
                        <Calendar size={8} className="opacity-70" /> {humanMeta.val}
                    </span>
                )}

                {humanMeta?.type === 'url' && (
                    <a 
                        href={humanMeta.val} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-accent/70 hover:text-accent bg-accent/5 hover:bg-accent/10 p-1 rounded transition-colors"
                        title="Open Link"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <ExternalLink size={10} />
                    </a>
                )}
            </span>
        )}
    </span>
  );
});