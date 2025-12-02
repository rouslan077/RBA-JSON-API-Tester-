
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { JsonValue } from './JsonValue';
import { JsonValueType, UpdateEvent } from '../types';
import { ChevronDown, Check } from 'lucide-react';

const Bracket = ({ children, onClick }: { children?: React.ReactNode, onClick?: (e: React.MouseEvent) => void }) => (
  <span 
    onClick={onClick} 
    className={`text-[#525252] select-none font-bold ${onClick ? 'cursor-pointer hover:text-gray-400' : ''}`}
  >
      {children}
  </span>
);

const Separator = () => <span className="text-[#333] select-none">,</span>;
const Colon = () => <span className="text-[#444] mr-[0.5em]">:</span>;

const ItemCount = ({ count, type }: { count: number, type: string }) => (
  <span 
    className="ml-[0.6em] text-[0.75em] leading-none text-gray-600 bg-[#111] border border-[#222] px-[0.5em] py-[0.2em] rounded-[0.3em] select-none inline-block align-middle"
  >
      {count} {count === 1 ? type.slice(0, -1) : type}
  </span>
);

interface JsonTreeProps {
  data: any;
  onUpdate: (key: string, newValue: JsonValueType, isSyncing: boolean, path: string) => void;
  path?: string;
  expandAllToken?: number;
  isRoot?: boolean;
  onAddVariant: (key: string, value: JsonValueType | JsonValueType[]) => void;
  onRemoveVariant: (key: string, value: JsonValueType) => void;
  getVariants: (key: string) => JsonValueType[];
  
  // Selection / Delete Mode Props
  isDeleteMode: boolean;
  selectedPaths: Set<string>;
  onToggleSelect: (path: string, data?: any) => void;
  onDelete?: (path: string) => void; // Deprecated but kept for type compat if needed (unused now)

  depth?: number;
  keyName?: string;
  isLast?: boolean; 
  lastUpdateEvent?: UpdateEvent | null;
  searchTerm?: string;
  activeMatch?: string | null;
  isTransient?: boolean;
}

export const JsonTree = React.memo(({ 
  data, 
  onUpdate, 
  path = 'root', 
  expandAllToken = 0,
  isRoot = false,
  onAddVariant,
  onRemoveVariant,
  getVariants,
  
  isDeleteMode,
  selectedPaths,
  onToggleSelect,
  
  depth = 0,
  keyName,
  isLast = true,
  lastUpdateEvent,
  searchTerm,
  activeMatch,
  isTransient,
}: JsonTreeProps) => {
  const [isCollapsed, setIsCollapsed] = useState(depth !== 0);
  const [localExpandToken, setLocalExpandToken] = useState(0);
  
  const keyRef = useRef<HTMLSpanElement>(null);

  const effectiveToken = Math.abs(localExpandToken) > Math.abs(expandAllToken) 
    ? localExpandToken 
    : expandAllToken;

  useEffect(() => {
    if (effectiveToken > 0) setIsCollapsed(false);
    if (effectiveToken < 0) setIsCollapsed(true);
  }, [effectiveToken]);

  useEffect(() => {
      if (activeMatch && isCollapsed) {
          if (activeMatch === `${path}::key`) return;
          const isDescendant = activeMatch.startsWith(`${path}.`) || activeMatch.startsWith(`${path}[`);
          if (isDescendant) {
              setIsCollapsed(false);
          }
      }
  }, [activeMatch, path, isCollapsed]);

  const myMatchId = keyName ? `${path}::key` : null;
  const isSearchActive = activeMatch === myMatchId;
  
  useEffect(() => {
      if (isSearchActive && keyRef.current) {
          keyRef.current.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
              inline: 'nearest'
          });
      }
  }, [isSearchActive]);

  const toggleCollapse = useCallback((e: React.MouseEvent) => {
    if (isDeleteMode) return; // Prevent collapse when selecting
    e.stopPropagation();
    
    setIsCollapsed(prev => {
        if (prev) setLocalExpandToken(Date.now());
        return !prev;
    });
  }, [isDeleteMode]);

  const isContainer = typeof data === 'object' && data !== null;

  const handleRowClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      
      if (isDeleteMode && !isRoot) {
          onToggleSelect(path, data);
          return;
      }
      
      if (isContainer) {
          e.preventDefault();
          toggleCollapse(e);
      }
  };

  const lineStyle = { '--depth': depth } as React.CSSProperties;
  
  const isActionable = isContainer || (isDeleteMode && !isRoot);
  const isSelected = selectedPaths.has(path);
  
  // Base row class without highlighting logic
  const rowClass = `json-line group/line relative flex items-center pr-2 w-full ${
      isActionable ? 'cursor-pointer' : ''
  } ${
      isDeleteMode && !isRoot 
        ? (isSelected ? 'bg-red-900/10' : 'hover:bg-white/5') 
        : 'rounded-sm -ml-2 pl-2'
  }`;
  
  const keyClass = `font-mono opacity-100 transition-opacity text-[#a1a1aa]`;

  const renderKey = () => {
    if (keyName === undefined) return null;
    
    let content: React.ReactNode = `"${keyName}"`;
    
    if (isSearchActive) {
        content = (
            <mark className={`search-highlight active ${isTransient ? 'flash' : ''}`}>{keyName}</mark>
        );
    } else if (searchTerm && keyName.toLowerCase().includes(searchTerm.toLowerCase())) {
        const parts = keyName.split(new RegExp(`(${searchTerm})`, 'gi'));
        content = (
            <>
                "{parts.map((part, i) => 
                    part.toLowerCase() === searchTerm.toLowerCase() ? (
                         <mark key={i} className="search-highlight">{part}</mark>
                    ) : (
                         <span key={i}>{part}</span>
                    )
                )}"
            </>
        );
    }

    return (
        <span ref={keyRef} className="select-none relative group/key mr-[0.5em]">
            <span className={keyClass}>
                 {isSearchActive || (searchTerm && keyName.toLowerCase().includes(searchTerm.toLowerCase())) ? content : `"${keyName}"`}
            </span>
            <span className="text-[#444]">:</span>
        </span>
    );
  };
  
  // Ergonomic Checkbox Component (Minimalist Redesign)
  const renderCheckbox = () => {
      if (!isDeleteMode || isRoot) return null;
      return (
          <div 
             onClick={(e) => { e.stopPropagation(); onToggleSelect(path, data); }}
             className={`
                mr-3 w-3.5 h-3.5 shrink-0 rounded-[3px] border transition-all duration-200 cursor-pointer z-20 group/check flex items-center justify-center
                ${isSelected 
                  ? 'bg-red-500 border-red-500 shadow-[0_0_6px_rgba(239,68,68,0.4)]' 
                  : 'bg-transparent border-gray-600 hover:border-gray-400'
                }
             `}
          >
              <Check 
                size={9} 
                strokeWidth={4}
                className={`text-black transition-transform duration-200 ${isSelected ? 'scale-100' : 'scale-0'}`} 
              />
          </div>
      );
  };

  // --- RENDER PRIMITIVE ---
  if (data === null || typeof data !== 'object') {
      return (
        <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
           {renderCheckbox()}
           <div className="json-line-content flex-1">
               <div className="inline-block relative">
                   {renderKey()}
                   
                   <div className={`rounded px-1 -mx-1 inline-block align-top`}>
                       <JsonValue 
                          value={data} 
                          objKey={keyName || ''} 
                          onUpdate={onUpdate} 
                          path={path}
                          onAddVariant={onAddVariant}
                          onRemoveVariant={onRemoveVariant}
                          getVariants={getVariants}
                          isDeleteMode={isDeleteMode}
                          lastUpdateEvent={lastUpdateEvent}
                          searchTerm={searchTerm}
                          activeMatch={activeMatch}
                          isTransient={isTransient}
                       />
                   </div>
                   {!isLast && <Separator />}
               </div>
           </div>
        </div>
      );
  }

  // --- RENDER ARRAY ---
  if (Array.isArray(data)) {
    if (data.length === 0) {
        return (
            <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
                {renderCheckbox()}
                <div className="json-line-content flex-1">
                    {renderKey()}
                    <Bracket>[]</Bracket>
                    {!isLast && <Separator />}
                </div>
            </div>
        );
    }
    
    return (
      <div className="min-w-0">
        <div 
            className={rowClass} 
            style={lineStyle} 
            onClick={handleRowClick}
        >
            {renderCheckbox()}

            <div className="json-line-content group/bracket flex-1">
                <span className={`chevron-icon ${isCollapsed ? 'closed' : ''}`}>
                    <ChevronDown size="0.9em" className="text-[#444] group-hover/bracket:text-[#888]" />
                </span>
                
                {renderKey()}

                <Bracket>[ </Bracket>
                {isCollapsed && (
                    <>
                        <ItemCount count={data.length} type="items" />
                        <Bracket> ]</Bracket>
                        {!isLast && <Separator />}
                    </>
                )}
            </div>
        </div>
        
        {!isCollapsed && (
            <div className="json-indent-block">
                {data.map((item, index) => (
                    <JsonTree 
                        key={`${path}[${index}]`}
                        data={item} 
                        onUpdate={onUpdate}
                        path={`${path}[${index}]`}
                        expandAllToken={effectiveToken}
                        onAddVariant={onAddVariant}
                        onRemoveVariant={onRemoveVariant}
                        getVariants={getVariants}
                        isDeleteMode={isDeleteMode}
                        onToggleSelect={onToggleSelect}
                        selectedPaths={selectedPaths}
                        depth={depth + 1}
                        keyName={undefined}
                        isLast={index === data.length - 1}
                        lastUpdateEvent={lastUpdateEvent}
                        searchTerm={searchTerm}
                        activeMatch={activeMatch}
                        isTransient={isTransient}
                    />
                ))}
            </div>
        )}
        
        {!isCollapsed && (
            <div 
                className={`json-line group/line relative flex items-center pr-2 w-full cursor-pointer transition-colors duration-200 rounded-sm -ml-2 pl-2`} 
                style={lineStyle} 
                onClick={toggleCollapse}
                title="Click to collapse block"
            >
                <div className="json-line-content">
                    <Bracket>]</Bracket>
                    {!isLast && <Separator />}
                </div>
            </div>
        )}
      </div>
    );
  }

  // --- RENDER OBJECT ---
  const keys = Object.keys(data);
  if (keys.length === 0) {
      return (
        <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
            {renderCheckbox()}
            <div className="json-line-content flex-1">
                {renderKey()}
                <Bracket>{'{'}{'}'}</Bracket>
                {!isLast && <Separator />}
            </div>
        </div>
      );
  }

  return (
      <div className="min-w-0">
        <div 
            className={rowClass} 
            style={lineStyle} 
            onClick={handleRowClick}
        >
            {renderCheckbox()}

            <div className="json-line-content group/bracket flex-1">
                <span className={`chevron-icon ${isCollapsed ? 'closed' : ''}`}>
                    <ChevronDown size="0.9em" className="text-[#444] group-hover/bracket:text-[#888]" />
                </span>

                {renderKey()}

                <Bracket>{'{'}</Bracket>
                {isCollapsed && (
                    <>
                        <ItemCount count={keys.length} type="keys" />
                        <Bracket>{'}'}</Bracket>
                        {!isLast && <Separator />}
                    </>
                )}
            </div>
        </div>

        {!isCollapsed && (
            <div className="json-indent-block">
                {keys.map((key, index) => (
                    <JsonTree 
                        key={`${path}.${key}`}
                        data={data[key]} 
                        onUpdate={onUpdate}
                        path={`${path}.${key}`}
                        expandAllToken={effectiveToken}
                        onAddVariant={onAddVariant}
                        onRemoveVariant={onRemoveVariant}
                        getVariants={getVariants}
                        isDeleteMode={isDeleteMode}
                        onToggleSelect={onToggleSelect}
                        selectedPaths={selectedPaths}
                        depth={depth + 1}
                        keyName={key}
                        isLast={index === keys.length - 1}
                        lastUpdateEvent={lastUpdateEvent}
                        searchTerm={searchTerm}
                        activeMatch={activeMatch}
                        isTransient={isTransient}
                    />
                ))}
            </div>
        )}

        {!isCollapsed && (
             <div 
                className={`json-line group/line relative flex items-center pr-2 w-full cursor-pointer transition-colors duration-200 rounded-sm -ml-2 pl-2`} 
                style={lineStyle} 
                onClick={toggleCollapse}
                title="Click to collapse block"
            >
                <div className="json-line-content">
                    <Bracket>{'}'}</Bracket>
                    {!isLast && <Separator />}
                </div>
            </div>
        )}
      </div>
  );
});
