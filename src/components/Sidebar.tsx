import React, { useState, useMemo } from 'react';
import {
  Plus,
  FileText,
  Trash2,
  Edit2,
  Copy,
  Search,
  Check,
  X,
  Folder,
  HardDrive,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { ProjectFile } from '../App';

interface SidebarProps {
  files: ProjectFile[];
  activeFileId: string;
  onFileSelect: (id: string) => void;
  onFileAdd: () => void;
  onFileDelete: (id: string) => void;
  onFileRename?: (id: string, newName: string) => void;
  onFileDuplicate?: (id: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  className?: string;
}

function Sidebar({
  files,
  activeFileId,
  onFileSelect,
  onFileAdd,
  onFileDelete,
  onFileRename,
  onFileDuplicate,
  isCollapsed = false,
  onToggleCollapse,
  className,
}: SidebarProps) {
  const [hoveredFileId, setHoveredFileId] = useState<string | null>(null);
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const handleStartRename = (file: ProjectFile, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingFileId(file.id);
    setEditingName(file.name);
  };

  const handleSaveRename = (id: string) => {
    if (editingName.trim() && onFileRename) {
      let finalName = editingName.trim();
      if (!/\.(py|txt|md|json|csv)$/i.test(finalName)) {
        finalName += '.py';
      }
      onFileRename(id, finalName);
    }
    setEditingFileId(null);
  };

  const handleCancelRename = () => {
    setEditingFileId(null);
  };

  const filteredFiles = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return q ? files.filter((f) => f.name.toLowerCase().includes(q)) : files;
  }, [files, searchQuery]);

  if (isCollapsed) {
    return (
      <aside
        className="w-[54px] border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center shrink-0 py-2 gap-2"
        dir="rtl"
      >
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="إظهار قائمة المخطوطات"
            aria-label="إظهار قائمة المخطوطات"
          >
            <PanelRightOpen size={17} />
          </button>
        )}

        <button
          type="button"
          onClick={onFileAdd}
          className="h-9 w-9 flex items-center justify-center rounded-xl text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
          title="إضافة مخطوطة جديدة"
          aria-label="إضافة مخطوطة جديدة"
        >
          <Plus size={17} />
        </button>

        <div className="w-6 h-px bg-slate-200 dark:bg-slate-800 my-0.5" />

        <div className="flex-1 w-full flex flex-col items-center gap-1.5 overflow-y-auto px-1.5 scrollbar-none">
          {files.map((file) => {
            const isActive = file.id === activeFileId;
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => onFileSelect(file.id)}
                className={`h-9 w-9 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                  isActive
                    ? 'bg-amber-100 dark:bg-slate-800 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700/60'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
                title={file.name}
                aria-label={file.name}
              >
                <FileText size={16} />
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={
        className ||
        'w-[224px] border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col shrink-0'
      }
      dir="rtl"
    >
      {/* Sidebar Header (unified subbar height) */}
      <div className="h-[var(--ui-subbar-h,42px)] px-3 text-xs font-bold flex justify-between items-center border-b border-slate-200/80 dark:border-slate-800/90 text-slate-800 dark:text-slate-200 shrink-0 gap-1">
        <span className="flex items-center gap-1.5 min-w-0">
          <Folder size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="truncate text-[13px]">المخطوطات</span>
          <span className="text-xs font-normal text-slate-400 dark:text-slate-500 tabular-nums">
            · {files.length}
          </span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onFileAdd}
            className="h-8 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 px-2 rounded-lg transition-colors flex items-center gap-1 text-xs font-bold shrink-0"
            title="إضافة مخطوطة جديدة"
          >
            <Plus size={14} />
            <span>جديد</span>
          </button>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="h-8 w-8 hidden md:flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="طي القائمة الجانبية"
              aria-label="طي القائمة الجانبية"
            >
              <PanelRightClose size={15} />
            </button>
          )}
        </div>
      </div>

      {/* File Search Input */}
      {files.length > 3 && (
        <div className="p-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="relative">
            <Search size={13} className="absolute right-2.5 top-2.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="البحث في المخطوطات..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pr-8 pl-2 bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      )}

      {/* Files List */}
      <div
        className="flex flex-col px-2 flex-1 overflow-y-auto py-2 space-y-1 custom-header-scroll"
        dir="rtl"
      >
        {filteredFiles.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400">لا توجد مخطوطات مطابقة</div>
        ) : (
          filteredFiles.map((file) => {
            const isActive = file.id === activeFileId;
            const isEditing = editingFileId === file.id;
            const showActions = isActive || hoveredFileId === file.id;

            return (
              <div
                key={file.id}
                className={`min-h-[38px] px-2.5 py-1.5 text-[13px] flex items-center justify-between gap-2 rounded-xl cursor-pointer transition-colors font-sans ${
                  isActive
                    ? 'bg-amber-50 dark:bg-slate-800/90 text-amber-800 dark:text-amber-300 font-bold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                }`}
                onClick={() => onFileSelect(file.id)}
                onMouseEnter={() => setHoveredFileId(file.id)}
                onMouseLeave={() => setHoveredFileId(null)}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1 w-full" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveRename(file.id);
                        if (e.key === 'Escape') handleCancelRename();
                      }}
                      autoFocus
                      className="w-full h-7 px-2 text-xs bg-white dark:bg-slate-900 border border-amber-500 rounded-md text-slate-900 dark:text-slate-100 outline-none font-sans"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRename(file.id)}
                      className="text-emerald-600 hover:text-emerald-500 p-1"
                      title="حفظ الاسم"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelRename}
                      className="text-slate-400 hover:text-slate-600 p-1"
                      title="إلغاء"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 overflow-hidden w-full">
                      <FileText
                        size={15}
                        className={
                          isActive
                            ? 'text-amber-600 dark:text-amber-400 shrink-0'
                            : 'text-slate-400 dark:text-slate-500 shrink-0'
                        }
                      />
                      <span className="truncate">{file.name}</span>
                    </div>

                    {showActions && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {onFileRename && (
                          <button
                            type="button"
                            onClick={(e) => handleStartRename(file, e)}
                            className="text-slate-400 hover:text-amber-600 p-1 rounded-md transition-colors"
                            title="إعادة تسمية"
                          >
                            <Edit2 size={13} />
                          </button>
                        )}
                        {onFileDuplicate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onFileDuplicate(file.id);
                            }}
                            className="text-slate-400 hover:text-amber-600 p-1 rounded-md transition-colors"
                            title="تكرار"
                          >
                            <Copy size={13} />
                          </button>
                        )}
                        {files.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onFileDelete(file.id);
                            }}
                            className="text-slate-400 hover:text-rose-500 p-1 rounded-md transition-colors"
                            title="حذف"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Storage Summary */}
      <div className="mt-auto px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5 font-medium">
          <HardDrive size={13} className="text-amber-600 dark:text-amber-400" />
          <span>حفظ ذكي</span>
        </span>
        <span className="tabular-nums font-medium">{files.length} ملف</span>
      </div>
    </aside>
  );
}

export default React.memo(Sidebar);
