
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { FileSystemState, FileSystemItem, NodeType } from '../types';
import { Folder, FolderOpen, FileJson, Trash2, Edit2, ChevronRight, ChevronDown } from 'lucide-react';

interface SidebarProps {
  items: FileSystemState;
  activeId: string | null;
  onSelect: (id: string | null) => void;
  onCreate: (type: NodeType) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onMove: (dragId: string, targetId: string, position: 'inside' | 'top' | 'bottom') => void;
  openFolders: Record<string, boolean>;
  onToggleFolder: (id: string) => void;
}

type DropPosition = 'inside' | 'top' | 'bottom';

interface DropTargetState {
  id: string;
  position: DropPosition;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  items, activeId, onSelect, onCreate, onDelete, onRename, onMove, openFolders, onToggleFolder 
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  
  // Drag & Drop State
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);

  // Security: Auto-Expand Refs
  const dragHoverTimeout = useRef<any>(null);
  const lastHoveredId = useRef<string | null>(null);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (dragHoverTimeout.current) clearTimeout(dragHoverTimeout.current);
    };
  }, []);

  // Memoize grouped items to prevent recalculation on every render
  const groupedItems = useMemo(() => {
    const grouped: Record<string, FileSystemItem[]> = {};
    Object.values(items).forEach((item: FileSystemItem) => {
      if (!grouped[item.parentId]) grouped[item.parentId] = [];
      grouped[item.parentId].push(item);
    });
    return grouped;
  }, [items]);

  const handleStartRename = (e: React.MouseEvent, item: FileSystemItem) => {
    e.stopPropagation();
    setRenamingId(item.id);
    setRenameValue(item.name);
  };

  const handleFinishRename = () => {
    if (renamingId && renameValue.trim()) {
      onRename(renamingId, renameValue.trim());
    }
    setRenamingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleFinishRename();
    if (e.key === 'Escape') setRenamingId(null);
  };

  // --- Drag and Drop Handlers ---

  const handleDragStart = (e: React.DragEvent, item: FileSystemItem) => {
      e.stopPropagation();
      setDragSourceId(item.id);
      e.dataTransfer.setData('application/json-sync-id', item.id);
      e.dataTransfer.effectAllowed = 'move';

      // Custom Ghost Image
      const ghost = document.createElement('div');
      ghost.textContent = item.name;
      ghost.style.position = 'absolute';
      ghost.style.top = '-1000px';
      ghost.style.background = '#22c55e';
      ghost.style.color = '#000';
      ghost.style.padding = '4px 8px';
      ghost.style.borderRadius = '4px';
      ghost.style.fontWeight = 'bold';
      ghost.style.fontSize = '12px';
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 0, 0);
      setTimeout(() => document.body.removeChild(ghost), 0);
  };

  const handleDragOver = (e: React.DragEvent, targetItem: FileSystemItem) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (!dragSourceId) return;
      if (dragSourceId === targetItem.id) return; // Can't drag onto self

      // Calculate Drop Zone
      const rect = e.currentTarget.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const height = rect.height;
      
      let position: DropPosition = 'inside';
      
      if (targetItem.type === 'file') {
          // Files cannot have children, so "inside" effectively means "sibling" (handled by logic usually)
          if (y < height / 2) position = 'top';
          else position = 'bottom';
      } else {
          // Folder - Adjusted Zones for Fluid Sorting
          // 30% Top, 30% Bottom, 40% Middle (Nest)
          if (y < height * 0.30) position = 'top';
          else if (y > height * 0.70) position = 'bottom';
          else position = 'inside';
      }

      // Prevent dragging parent into child (Circular check logic in App.tsx mainly, but safe here)
      if (items[dragSourceId]?.parentId === targetItem.id && position === 'inside') {
           // moving into immediate parent is no-op
      }

      // SECURITY FEATURE: Auto-Expand folder on hover
      const isFolder = targetItem.type === 'folder';
      const isInside = position === 'inside';
      const isClosed = !openFolders[targetItem.id];

      if (isFolder && isInside && isClosed) {
          if (lastHoveredId.current !== targetItem.id) {
               // Start a timer when hovering a new closed folder
               if (dragHoverTimeout.current) clearTimeout(dragHoverTimeout.current);
               lastHoveredId.current = targetItem.id;
               
               dragHoverTimeout.current = setTimeout(() => {
                   onToggleFolder(targetItem.id);
               }, 600); 
          }
      } else {
          // If we moved out of "inside" zone or changed target, cancel timer
          if (lastHoveredId.current === targetItem.id && !isInside) {
               if (dragHoverTimeout.current) clearTimeout(dragHoverTimeout.current);
               lastHoveredId.current = null;
          }
          if (lastHoveredId.current !== targetItem.id) {
               if (dragHoverTimeout.current) clearTimeout(dragHoverTimeout.current);
               lastHoveredId.current = null;
          }
      }

      // Optimization: Only update state if changed to reduce re-renders
      if (dropTarget?.id !== targetItem.id || dropTarget?.position !== position) {
          setDropTarget({ id: targetItem.id, position });
      }
      
      e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetItem: FileSystemItem) => {
      e.preventDefault();
      e.stopPropagation();

      // Clear security timer
      if (dragHoverTimeout.current) clearTimeout(dragHoverTimeout.current);
      lastHoveredId.current = null;
      
      const dragId = e.dataTransfer.getData('application/json-sync-id');
      
      if (dragId && dropTarget) {
          onMove(dragId, dropTarget.id, dropTarget.position);
      }
      
      setDropTarget(null);
      setDragSourceId(null);
  };

  const handleRootDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (dropTarget?.id !== 'root') {
          setDropTarget({ id: 'root', position: 'inside' });
      }
      
      // Clear security timer if dragging over root area
      if (dragHoverTimeout.current) clearTimeout(dragHoverTimeout.current);
      lastHoveredId.current = null;
  };
  
  const handleRootDrop = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const dragId = e.dataTransfer.getData('application/json-sync-id');
      if (dragId) {
          onMove(dragId, 'root', 'inside');
      }
      setDropTarget(null);
      setDragSourceId(null);
  };

  // --- Tree Rendering ---

  const renderTree = (parentId: string, level = 0) => {
    // Clone array to avoid mutating memoized data during sort
    const children = [...(groupedItems[parentId] || [])];
    
    // Custom Sort: Rank > Name (Mixed Files/Folders)
    children.sort((a, b) => {
      if ((a.rank ?? 0) !== (b.rank ?? 0)) {
          return (a.rank ?? 0) - (b.rank ?? 0);
      }
      return a.name.localeCompare(b.name);
    });

    return children.map(item => {
      const isOpen = openFolders[item.id];
      const isActive = activeId === item.id;
      const isRenaming = renamingId === item.id;
      
      const isDraggingSelf = dragSourceId === item.id;
      const isTarget = dropTarget?.id === item.id;
      const position = dropTarget?.position;
      
      const paddingLeft = level * 10 + 12;

      return (
        <React.Fragment key={item.id}>
          <div 
            draggable={!isRenaming}
            onDragStart={(e) => handleDragStart(e, item)}
            onDragOver={(e) => handleDragOver(e, item)}
            onDrop={(e) => handleDrop(e, item)}
            className={`
              group flex items-center justify-between py-1 pr-2 cursor-pointer select-none transition-all duration-100 border-l-2 text-[13px] relative
              ${isDraggingSelf ? 'opacity-40' : ''}
              ${!isDraggingSelf && isActive && !isTarget ? 'bg-bgHover border-accent text-accent' : 'border-transparent'}
              ${!isDraggingSelf && !isActive && !isTarget ? 'text-textMuted hover:text-textMain hover:bg-bgHover/30' : ''}
              ${isTarget && position === 'inside' ? 'bg-accent/20 border-accent text-white' : ''}
            `}
            style={{ paddingLeft: `${paddingLeft}px` }}
            onClick={(e) => {
                e.stopPropagation(); // Stop propagation to prevent hitting root deselect
                if (item.type === 'folder') {
                    onToggleFolder(item.id);
                    onSelect(item.id);
                } else {
                    onSelect(item.id);
                }
            }}
          >
            {/* Insertion Line Indicators - Enhanced Visibility */}
            {isTarget && position === 'top' && (
                <div className="absolute top-0 left-0 right-0 h-[2px] bg-accent z-20 pointer-events-none shadow-[0_0_8px_rgba(34,197,94,1)]"></div>
            )}
             {isTarget && position === 'bottom' && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-accent z-20 pointer-events-none shadow-[0_0_8px_rgba(34,197,94,1)]"></div>
            )}

            <div className="flex items-center flex-1 min-w-0 gap-1.5 pointer-events-none">
              <span className={`shrink-0 ${isTarget && position === 'inside' ? 'text-accent' : 'opacity-70'}`}>
                {item.type === 'folder' 
                  ? (isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />) 
                  : <FileJson size={13} />
                }
              </span>
              
              {isRenaming ? (
                <input
                  autoFocus
                  type="text"
                  className="bg-bgDark text-textMain border border-border rounded px-1 py-0 text-xs w-full focus:border-accent focus:outline-none pointer-events-auto"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={handleFinishRename}
                  onKeyDown={handleKeyDown}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span className={`truncate font-medium ${isActive ? 'text-textMain' : ''}`}>{item.name}</span>
              )}
            </div>

            <div className="hidden group-hover:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              <button 
                onClick={(e) => handleStartRename(e, item)}
                className="p-1 hover:bg-bgDark rounded text-textMuted hover:text-textMain"
                title="Rename"
              >
                <Edit2 size={10} />
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); onDelete(item.id); }}
                className="p-1 hover:bg-red-500/20 rounded text-textMuted hover:text-red-400"
                title="Delete"
              >
                <Trash2 size={10} />
              </button>
            </div>
          </div>
          {item.type === 'folder' && isOpen && renderTree(item.id, level + 1)}
        </React.Fragment>
      );
    });
  };

  const isRootActive = dropTarget?.id === 'root';

  const handleBackgroundClick = (e: React.MouseEvent) => {
    // Only deselect if the current active item is NOT a file (i.e. is null or a folder)
    if (activeId && items[activeId]?.type === 'file') {
        return;
    }
    onSelect(null);
  };

  return (
    <aside className="w-full bg-bgSurface flex flex-col h-full">
      {/* Compact Header Actions */}
      <div className="h-12 px-3 border-b border-border bg-bgSurface/50 flex items-center shrink-0">
        <div className="flex gap-2 w-full">
          <button 
            onClick={(e) => { e.stopPropagation(); onCreate('folder'); }}
            className="flex-1 bg-bgHover hover:bg-border text-textMain text-[11px] py-1.5 px-2 rounded border border-border flex items-center justify-center gap-1.5 transition-all"
          >
            <Folder size={11} className="text-textMuted" /> <span className="font-medium">Folder</span>
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); onCreate('file'); }}
            className="flex-1 bg-accent/10 hover:bg-accent/20 text-accent text-[11px] py-1.5 px-2 rounded border border-accent/20 flex items-center justify-center gap-1.5 transition-all"
          >
            <FileJson size={11} /> <span className="font-medium">File</span>
          </button>
        </div>
      </div>

      {/* Tree */}
      <div 
        className="flex-1 overflow-y-auto py-2 scrollbar-thin relative flex flex-col"
        onClick={handleBackgroundClick} 
        onDragOver={(e) => {
             e.preventDefault();
             e.stopPropagation();
             // Only highlight root if we are strictly hovering the empty space
             if (e.target === e.currentTarget) {
                 if (dropTarget?.id !== 'root') setDropTarget({ id: 'root', position: 'inside' });
             }
        }}
        onDrop={handleRootDrop}
      >
        {renderTree('root')}
        
        {/* Minimalist Tree Illustration Drop Zone */}
        <div 
            className={`flex-1 min-h-[100px] flex items-end justify-center pb-20 transition-colors relative overflow-hidden mt-4 cursor-default
                ${isRootActive ? 'bg-accent/5' : ''}
            `}
            onDragOver={handleRootDragOver}
            onDrop={handleRootDrop}
            onClick={(e) => { e.stopPropagation(); handleBackgroundClick(e); }}
        >
            <div className={`transition-all duration-500 ease-out ${isRootActive ? 'text-accent scale-105 opacity-80' : 'text-[#222] opacity-50'}`}>
                <svg width="120" height="80" viewBox="0 0 120 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="60" cy="10" r="3" fill="currentColor" />
                    <path d="M60 10 L 60 40" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M60 40 L 30 60" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M60 40 L 90 60" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M60 40 L 60 70" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="30" cy="60" r="2" fill="currentColor" />
                    <circle cx="90" cy="60" r="2" fill="currentColor" />
                    <circle cx="60" cy="70" r="2" fill="currentColor" />
                </svg>
            </div>
            
            {isRootActive && (
                <div className="absolute top-10 w-full flex justify-center text-[10px] font-bold tracking-widest uppercase text-accent/80 animate-fade-in pointer-events-none">
                    Drop to Root
                </div>
            )}
        </div>
      </div>

      <div className="p-4 border-t border-border mt-auto">
        <div className="flex flex-col gap-0.5 opacity-30 hover:opacity-100 transition-all duration-500 group cursor-default">
           <div className="flex items-center gap-2 text-[10px] font-mono text-textMuted">
              <span>© {new Date().getFullYear()}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-current"></span>
              <span className="group-hover:text-white transition-colors">API JSON Tester</span>
           </div>
           <div className="text-[10px] text-textMuted/80 flex items-center gap-1">
              <span>Created by</span>
              <span className="font-medium text-textMuted group-hover:text-accent transition-colors duration-300">Rouslan BJAKHOV</span>
           </div>
        </div>
      </div>
    </aside>
  );
}
