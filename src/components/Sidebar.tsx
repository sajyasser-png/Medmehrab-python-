import React, { useState, useMemo } from 'react';
import { Plus, FileText, Trash2, Edit2, Copy, Search, Check, X, Folder, HardDrive } from 'lucide-react';
import { ProjectFile } from '../App';

interface SidebarProps {
  files: ProjectFile[];
  activeFileId: string;
  onFileSelect: (id: string) => void;
  onFileAdd: () => void;
  onFileDelete: (id: string) => void;
  onFileRename?: (id: string, newName: string) => void;
  onFileDuplicate?: (id: string) => void;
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
  className = 'w-[240px] border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col shrink-0',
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

  return (
    <aside className={className} dir="rtl">
      {/* Sidebar Header */}
      <div className="px-3.5 py-2.5 text-xs font-bold flex justify-between items-center border-b border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300">
        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <Folder size={14} className="text-amber-600 dark:text-amber-400" />
          <span>مكتبة المخطوطات</span>
        </span>
        <button
          type="button"
          onClick={onFileAdd}
          className="text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/60 px-2 py-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-bold"
          title="إضافة مخطوطة جديدة"
        >
          <Plus size={14} />
          <span>جديد</span>
        </button>
      </div>

      {/* File Search Input */}
      {files.length > 3 && (
        <div className="p-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="relative">
            <Search size={12} className="absolute right-2.5 top-2.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="البحث في المخطوطات..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pr-7 pl-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-amber-500"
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
          <div className="p-4 text-center text-[11px] text-slate-400">لا توجد مخطوطات مطابقة</div>
        ) : (
          filteredFiles.map((file) => {
            const isActive = file.id === activeFileId;
            const isEditing = editingFileId === file.id;
            const showActions = isActive || hoveredFileId === file.id;

            return (
              <div
                key={file.id}
                className={`px-2.5 py-2 text-[12px] flex items-center justify-between gap-2 rounded-xl cursor-pointer transition-all font-sans ${
                  isActive
                    ? 'bg-amber-50 dark:bg-slate-800/90 text-amber-800 dark:text-amber-300 font-bold border border-amber-200/80 dark:border-slate-700'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 border border-transparent'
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
                      className="w-full px-2 py-0.5 text-xs bg-white dark:bg-slate-900 border border-amber-500 rounded-md text-slate-900 dark:text-slate-100 outline-none font-sans"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRename(file.id)}
                      className="text-emerald-600 hover:text-emerald-500 p-0.5"
                      title="حفظ الاسم"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelRename}
                      className="text-slate-400 hover:text-slate-600 p-0.5"
                      title="إلغاء"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 overflow-hidden w-full">
                      <FileText
                        size={14}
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
                            <Edit2 size={12} />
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
                            <Copy size={12} />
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
                            <Trash2 size={12} />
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
      <div className="mt-auto px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5 font-medium">
          <HardDrive size={13} className="text-amber-600 dark:text-amber-400" />
          <span>حفظ تلقائي</span>
        </span>
        <span className="tabular-nums font-medium">{files.length} ملف</span>
      </div>
    </aside>
  );
}

export default React.memo(Sidebar);
