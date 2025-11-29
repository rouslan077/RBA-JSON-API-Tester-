import React, { useState, useEffect } from 'react';
import { JsonValue } from './JsonValue';
import { JsonValueType } from '../types';
import { ChevronDown, Minus } from 'lucide-react';

// Helper components
const Bracket = ({ children, onClick }: { children?: React.ReactNode, onClick?: (e: React.MouseEvent) => void }) => (
  <span 
    onClick={onClick} 
    className={`text-[#525252] select-none font-bold ${onClick ? 'cursor-pointer hover:text-gray-400' : ''}`}
  >
      {children}
  </span>
);

const Separator = () => <span className="text-[#333] select-none">,</span>;
const Colon = () => <span className="text-[#444] mr-1.5">:</span>;

const ItemCount = ({ count, type }: { count: number, type: string }) => (
  <span className="text-gray-600 text-[10px] ml-2 italic select-none bg-[#111] border border-[#222] px-1.5 rounded-sm">
      {count} {count === 1 ? type.slice(0, -1) : type}
  </span>
);

interface JsonTreeProps {
  data: any;
  onUpdate: (key: string, newValue: JsonValueType, isSyncing: boolean, path: string) => void;
  path?: string;
  expandAllToken?: number;
  searchTerm?: string;
  isRoot?: boolean;
  onAddVariant: (key: string, value: JsonValueType) => void;
  getVariants: (key: string) => JsonValueType[];
  isDeleteMode: boolean;
  onDelete: (path: string) => void;
  depth?: number;
  keyName?: string;
  isLast?: boolean; 
}

export const JsonTree: React.FC<JsonTreeProps> = ({ 
  data, 
  onUpdate, 
  path = 'root', 
  expandAllToken = 0,
  searchTerm = '',
  isRoot = false,
  onAddVariant,
  getVariants,
  isDeleteMode,
  onDelete,
  depth = 0,
  keyName,
  isLast = true
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  useEffect(() => {
    if (expandAllToken > 0) setIsCollapsed(false);
    if (expandAllToken < 0) setIsCollapsed(true);
  }, [expandAllToken]);

  useEffect(() => {
    if (searchTerm && typeof data === 'object' && data !== null) {
        const jsonStr = JSON.stringify(data).toLowerCase();
        if (jsonStr.includes(searchTerm)) {
            setIsCollapsed(false);
        }
    }
  }, [searchTerm, data]);
  
  const toggleCollapse = (e: React.MouseEvent) => {
    if (isDeleteMode) return; // Allow bubble to delete row
    e.stopPropagation();
    setIsCollapsed(!isCollapsed);
  };

  const handleIconDelete = (e: React.MouseEvent) => {
      e.stopPropagation();
      onDelete(path);
  };

  const handleRowClick = (e: React.MouseEvent) => {
      if (isDeleteMode && !isRoot) {
          e.stopPropagation();
          onDelete(path);
      }
  };

  const lineStyle = { '--depth': depth } as React.CSSProperties;
  const rowClass = `json-line group/line ${isDeleteMode && !isRoot ? 'cursor-pointer hover:bg-red-500/10 transition-colors' : ''}`;

  // Search Match Highlighting
  const isKeyMatch = keyName && searchTerm && keyName.toLowerCase().includes(searchTerm);
  
  // Sober, Metallic Key Color: Zinc-400 (#a1a1aa)
  // This allows the Neon Green Values to pop
  const keyClass = `font-mono opacity-100 transition-opacity ${isKeyMatch ? 'bg-yellow-500/30 text-yellow-200 search-match' : 'text-[#a1a1aa]'}`;

  // --- RENDER PRIMITIVE ---
  if (data === null || typeof data !== 'object') {
      const valStr = String(data).toLowerCase();
      const isValueMatch = searchTerm && valStr.includes(searchTerm);

      return (
        <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
           {isDeleteMode && !isRoot && (
             <div onClick={handleIconDelete} className="delete-btn" title="Delete line">
                <Minus size={10} strokeWidth={3} />
             </div>
           )}
           <div className="json-line-content">
               <div className="inline-block">
                   {/* Key Label (if present) */}
                   {keyName !== undefined && (
                       <span className="select-none">
                           <span className={keyClass}>"{keyName}"</span>
                           <Colon />
                       </span>
                   )}
                   
                   {/* Value */}
                   <div className={`hover:bg-[#1a1a1a] rounded px-1 -mx-1 inline-block align-top ${isValueMatch ? "bg-yellow-500/20 search-match" : ""}`}>
                       <JsonValue 
                          value={data} 
                          objKey={keyName || ''} 
                          onUpdate={onUpdate} 
                          path={path}
                          onAddVariant={onAddVariant}
                          getVariants={getVariants}
                          isDeleteMode={isDeleteMode}
                       />
                   </div>
                   
                   {/* Comma */}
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
                {isDeleteMode && !isRoot && (
                     <div onClick={handleIconDelete} className="delete-btn" title="Delete array">
                        <Minus size={10} strokeWidth={3} />
                     </div>
                )}
                <div className="json-line-content">
                    {keyName !== undefined && (
                        <span className="select-none">
                            <span className={keyClass}>"{keyName}"</span>
                            <Colon />
                        </span>
                    )}
                    <Bracket>[]</Bracket>
                    {!isLast && <Separator />}
                </div>
            </div>
        );
    }
    
    return (
      <div className="min-w-0">
        {/* Header Line */}
        <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
            {isDeleteMode && !isRoot && (
                 <div onClick={handleIconDelete} className="delete-btn" title="Delete array">
                    <Minus size={10} strokeWidth={3} />
                 </div>
            )}

            <div className="json-line-content cursor-pointer group/bracket" onClick={toggleCollapse}>
                {/* Absolute Chevron */}
                <span className={`chevron-icon ${isCollapsed ? 'closed' : ''}`}>
                    <ChevronDown size={12} className="text-[#444] group-hover/bracket:text-[#888]" />
                </span>
                
                {keyName !== undefined && (
                    <span className="select-none">
                        <span className={keyClass}>"{keyName}"</span>
                        <Colon />
                    </span>
                )}

                <Bracket onClick={toggleCollapse}>[</Bracket>
                {isCollapsed && (
                    <>
                        <ItemCount count={data.length} type="items" />
                        <Bracket onClick={toggleCollapse}>]</Bracket>
                        {!isLast && <Separator />}
                    </>
                )}
            </div>
        </div>
        
        {/* Expanded Children - using CSS class for strict alignment */}
        {!isCollapsed && (
            <div className="json-indent-block">
                {data.map((item, index) => (
                    <JsonTree 
                        key={`${path}[${index}]`}
                        data={item} 
                        onUpdate={onUpdate}
                        path={`${path}[${index}]`}
                        expandAllToken={expandAllToken}
                        searchTerm={searchTerm}
                        onAddVariant={onAddVariant}
                        getVariants={getVariants}
                        isDeleteMode={isDeleteMode}
                        onDelete={onDelete}
                        depth={depth + 1}
                        keyName={undefined}
                        isLast={index === data.length - 1}
                    />
                ))}
            </div>
        )}
        
        {/* Closing Bracket Line - Align with Header */}
        {!isCollapsed && (
            <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
                <div className="json-line-content">
                    <Bracket onClick={toggleCollapse}>]</Bracket>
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
             {isDeleteMode && !isRoot && (
                 <div onClick={handleIconDelete} className="delete-btn" title="Delete object">
                    <Minus size={10} strokeWidth={3} />
                 </div>
            )}
            <div className="json-line-content">
                {keyName !== undefined && (
                    <span className="select-none">
                        <span className={keyClass}>"{keyName}"</span>
                        <Colon />
                    </span>
                )}
                <Bracket>{'{'}{'}'}</Bracket>
                {!isLast && <Separator />}
            </div>
        </div>
      );
  }

  return (
      <div className="min-w-0">
        {/* Header Line */}
        <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
            {isDeleteMode && !isRoot && (
                 <div onClick={handleIconDelete} className="delete-btn" title="Delete object">
                    <Minus size={10} strokeWidth={3} />
                 </div>
            )}

            <div className="json-line-content cursor-pointer group/bracket" onClick={toggleCollapse}>
                {/* Absolute Chevron */}
                <span className={`chevron-icon ${isCollapsed ? 'closed' : ''}`}>
                    <ChevronDown size={12} className="text-[#444] group-hover/bracket:text-[#888]" />
                </span>

                {keyName !== undefined && (
                    <span className="select-none">
                        <span className={keyClass}>"{keyName}"</span>
                        <Colon />
                    </span>
                )}

                <Bracket onClick={toggleCollapse}>{'{'}</Bracket>
                {isCollapsed && (
                    <>
                        <ItemCount count={keys.length} type="keys" />
                        <Bracket onClick={toggleCollapse}>{'}'}</Bracket>
                        {!isLast && <Separator />}
                    </>
                )}
            </div>
        </div>

        {/* Expanded Children */}
        {!isCollapsed && (
            <div className="json-indent-block">
                {keys.map((key, index) => (
                    <JsonTree 
                        key={`${path}.${key}`}
                        data={data[key]} 
                        onUpdate={onUpdate}
                        path={`${path}.${key}`}
                        expandAllToken={expandAllToken}
                        searchTerm={searchTerm}
                        onAddVariant={onAddVariant}
                        getVariants={getVariants}
                        isDeleteMode={isDeleteMode}
                        onDelete={onDelete}
                        depth={depth + 1}
                        keyName={key}
                        isLast={index === keys.length - 1}
                    />
                ))}
            </div>
        )}

        {/* Closing Bracket Line */}
        {!isCollapsed && (
             <div className={rowClass} style={lineStyle} onClick={handleRowClick}>
                <div className="json-line-content">
                    <Bracket onClick={toggleCollapse}>{'}'}</Bracket>
                    {!isLast && <Separator />}
                </div>
            </div>
        )}
      </div>
  );
};