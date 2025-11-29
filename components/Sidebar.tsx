import React, { useState } from 'react';
import { FileSystemState, FileSystemItem, NodeType } from '../types';
import { Folder, FolderOpen, FileJson, Trash2, Edit2, ChevronRight, ChevronDown } from 'lucide-react';

interface SidebarProps {
  items: FileSystemState;
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: (type: NodeType) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onMove: (dragId: string, targetId: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  items, activeId, onSelect, onCreate, onDelete, onRename, onMove 
}) => {
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  
  // Drag & Drop State
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);

  const toggleFolder = (id: string) => {
    setOpenFolders(prev => ({ ...prev, [id]: !prev[id] }));
  };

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

      // Custom Ghost Image (Clean visual)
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
      e.stopPropagation(); // CRITICAL: Stop bubbling to parent folders
      
      // Anomaly Detection 1: Don't highlight self
      if (dragSourceId === targetItem.id) {
          setDragOverId(null);
          return;
      }

      // Anomaly Detection 2: Don't highlight direct parent (useless move)
      if (dragSourceId && items[dragSourceId]?.parentId === targetItem.id && targetItem.type === 'folder') {
          setDragOverId(null);
          return;
      }
      
      // Anomaly Detection 3: Don't drag parent into its own child (Circular)
      // (This is also checked in App.tsx logic, but visual feedback here is good)
      
      e.dataTransfer.dropEffect = 'move';
      
      if (dragOverId !== targetItem.id) {
          setDragOverId(targetItem.id);
      }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverId(null);
      setDragSourceId(null);
      
      const dragId = e.dataTransfer.getData('application/json-sync-id');
      
      if (dragId && dragId !== targetId) {
          onMove(dragId, targetId);
      }
  };

  // --- Tree Rendering ---

  const organizeItems = () => {
    const grouped: Record<string, FileSystemItem[]> = {};
    Object.values(items).forEach((item: FileSystemItem) => {
      if (!grouped[item.parentId]) grouped[item.parentId] = [];
      grouped[item.parentId].push(item);
    });
    return grouped;
  };

  const groupedItems = organizeItems();

  const renderTree = (parentId: string, level = 0) => {
    const children = groupedItems[parentId] || [];
    
    children.sort((a, b) => {
      if (a.type === 'folder' && b.type !== 'folder') return -1;
      if (a.type !== 'folder' && b.type === 'folder') return 1;
      return a.name.localeCompare(b.name);
    });

    return children.map(item => {
      const isOpen = openFolders[item.id];
      const isActive = activeId === item.id;
      const isRenaming = renamingId === item.id;
      
      // Visual Feedback Logic
      const isDragOver = dragOverId === item.id;
      const isDraggingSelf = dragSourceId === item.id;
      
      const paddingLeft = level * 10 + 12;

      return (
        <React.Fragment key={item.id}>
          <div 
            draggable={!isRenaming}
            onDragStart={(e) => handleDragStart(e, item)}
            onDragOver={(e) => handleDragOver(e, item)}
            onDrop={(e) => handleDrop(e, item.id)}
            className={`
              group flex items-center justify-between py-1 pr-2 cursor-pointer select-none transition-all duration-150 border-l-2 text-[13px] relative
              ${isDraggingSelf ? 'opacity-50' : ''}
              ${isDragOver 
                 ? 'bg-accent/20 border-accent z-10' // Highlighting Drop Target
                 : 'border-transparent'
              }
              ${!isDragOver && isActive 
                ? 'bg-bgHover border-accent text-accent' 
                : !isDragOver ? 'text-textMuted hover:text-textMain hover:bg-bgHover/30' : ''}
            `}
            style={{ paddingLeft: `${paddingLeft}px` }}
            onClick={() => {
                if (item.type === 'folder') {
                    toggleFolder(item.id);
                    onSelect(item.id);
                } else {
                    onSelect(item.id);
                }
            }}
          >
            <div className="flex items-center flex-1 min-w-0 gap-1.5 pointer-events-none">
              <span className="opacity-70 shrink-0">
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

  return (
    <aside className="w-56 bg-bgSurface flex flex-col border-r border-border h-full">
      {/* Compact Header Actions */}
      <div className="p-3 border-b border-border bg-bgSurface/50">
        <div className="flex gap-2">
          <button 
            onClick={() => onCreate('folder')}
            className="flex-1 bg-bgHover hover:bg-border text-textMain text-[11px] py-1.5 px-2 rounded border border-border flex items-center justify-center gap-1.5 transition-all"
          >
            <Folder size={11} className="text-textMuted" /> <span className="font-medium">Folder</span>
          </button>
          <button 
            onClick={() => onCreate('file')}
            className="flex-1 bg-accent/10 hover:bg-accent/20 text-accent text-[11px] py-1.5 px-2 rounded border border-accent/20 flex items-center justify-center gap-1.5 transition-all"
          >
            <FileJson size={11} /> <span className="font-medium">File</span>
          </button>
        </div>
      </div>

      {/* Tree */}
      <div 
        className="flex-1 overflow-y-auto py-2 scrollbar-thin relative"
        onDragOver={(e) => {
             e.preventDefault();
             e.stopPropagation();
             if (dragOverId !== 'root') setDragOverId('root');
        }}
        onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOverId(null);
            setDragSourceId(null);
            const dragId = e.dataTransfer.getData('application/json-sync-id');
            if (dragId) onMove(dragId, 'root');
        }}
        onDragLeave={(e) => {
             // Optional: Clear root dragOver if leaving the container
             // but keeping it 'sticky' feels better for root drops
        }}
      >
        {renderTree('root')}
        
        {/* Explicit Empty space drop zone for Root */}
        <div 
            className={`flex-1 min-h-[50px] transition-colors flex items-center justify-center text-[10px] text-gray-700 select-none
                ${dragOverId === 'root' ? 'bg-accent/5 border-2 border-dashed border-accent/30 m-2 rounded' : ''}
            `}
        >
            {dragOverId === 'root' ? 'Drop to Root' : ''}
        </div>
      </div>

      {/* Attribution Footer */}
      <div className="p-3 border-t border-border mt-auto bg-bgSurface/50">
        <div className="flex flex-col items-center justify-center text-center opacity-40 hover:opacity-80 transition-opacity">
            <p className="text-[9px] uppercase tracking-widest font-semibold">Created by</p>
            <p className="text-[10px] font-medium font-sans text-accent">Rouslan BJAKHOV</p>
        </div>
      </div>
    </aside>
  );
};