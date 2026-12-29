/**
 * Client half of the knowledge-base bundle.
 *
 * Registers the sidebar manager panel, the composer "+" command and mount
 * picker, and an ambient indicator for the knowledge base mounted on a session.
 * All data operations go through the authenticated Host route; no Harness
 * Client package is imported as a runtime module.
 */
window.__ModuleLoader__.load({
  id: 'dsh-knowledge-base',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const NS = 'knowledge-base'
    const PANEL_ID = 'knowledge-base'
    const ROUTE = 'api/knowledge-base'
    const ARCHIVE_ROUTE = 'api/knowledge-base/archive'
    const MAX_BASE_FILE_BYTES = 20 * 1024 * 1024
    const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024

    const DICT = {
      en: {
        panel: 'Knowledge bases',
        commandLabel: 'Knowledge base',
        commandDescription: 'Mount one or more knowledge bases on this session as front knowledge.',
        subtitle: 'Import source material, mount one base per session as front knowledge. Supports TXT, Markdown, Word, PDF, and EPUB.',
        newBase: 'New knowledge base',
        importAll: 'Import archive',
        exportAll: 'Export all',
        create: 'Create',
        cancel: 'Cancel',
        save: 'Save changes',
        close: 'Close',
        retry: 'Retry',
        loading: 'Loading knowledge bases…',
        noBasesTitle: 'No knowledge bases yet',
        noBasesBody: 'Create a knowledge base, add documents, then mount it from the "+" menu in any conversation.',
        createFirst: 'Create a knowledge base',
        importFirst: 'Import an archive',
        baseSettings: 'Knowledge base settings',
        createBaseTitle: 'Create a knowledge base',
        createBaseHint: 'Give it a clear name and a short description so it is easy to pick in a conversation.',
        nameLabel: 'Name',
        namePlaceholder: 'For example: Product handbook',
        descriptionLabel: 'Description (optional)',
        descriptionPlaceholder: 'What does this knowledge base cover?',
        nameRequired: 'Enter a knowledge base name.',
        nameTooLong: 'The name can be at most 120 characters.',
        descriptionTooLong: 'The description can be at most 1000 characters.',
        nameTaken: 'A knowledge base with that name already exists.',
        saving: 'Saving…',
        creating: 'Creating…',
        saved: 'Changes saved.',
        created: 'Knowledge base created. Add documents below.',
        deletedBase: 'Knowledge base deleted.',
        docRemoved: 'Document removed.',
        documentsTitle: 'Documents',
        documentsHint: 'Add source files here. Re-importing a file with the same name updates it in place.',
        docCount: '{count} documents',
        baseMeta: '{docs} documents · {chars} chars',
        docMeta: '{chars} chars · {parts} passages',
        updated: 'Updated {date}',
        emptyDocsTitle: 'No documents yet',
        emptyDocsHint: 'Add a TXT, Markdown, Word, PDF, or EPUB document to give this knowledge base content.',
        dropTitle: 'Drop documents here, or click to choose files',
        dropHint: 'TXT, MD, DOCX, DOC, PDF, EPUB · up to 20 MB each',
        dropActive: 'Release to import',
        remove: 'Remove',
        confirmRemove: 'Confirm remove',
        truncated: 'Truncated to the document length limit',
        deleteBase: 'Delete knowledge base',
        deleteBaseTitle: 'Delete this knowledge base?',
        deleteBaseBody: '“{name}” and its {count} document(s) will be removed, along with any session mount that uses it. This cannot be undone.',
        confirmDelete: 'Delete',
        deleting: 'Deleting…',
        importDone: 'Imported {count} document(s).',
        importDoneWithUpdated: 'Imported {count} document(s), updating {updated} existing one(s).',
        importDoneWithErrors: 'Imported {count} document(s); {failed} file(s) failed.',
        exportEmpty: 'There is nothing to export yet.',
        exported: 'Exported all {count} knowledge base(s).',
        importedArchive: 'Imported {imported} knowledge base(s): {added} added and {replaced} replaced, with {documents} document(s) in total.',
        busyFiles: 'Parsing document {current}/{total}: {name}',
        busyArchive: 'Importing knowledge base archive…',
        busyExport: 'Exporting all knowledge bases…',
        busySave: 'Saving…',
        busyDelete: 'Deleting…',
        busyRemoveDoc: 'Removing document…',
        busyAttach: 'Mounting…',
        pickerTitle: 'Manage knowledge bases for this session',
        pickerDescription: 'Mount several knowledge bases at once. Click a base to mount or unmount it; for each question the assistant retrieves relevant passages from every mounted base.',
        pickerSearch: 'Search knowledge bases…',
        pickerEmpty: 'No knowledge bases yet',
        pickerEmptyHint: 'Create a knowledge base, add documents, then come back to mount it.',
        pickerCreate: 'Open knowledge bases',
        pickerNone: 'Unmount all',
        pickerNoneHint: 'Remove every knowledge base from this session.',
        pickerCurrent: 'Mounted',
        pickerDone: 'Done',
        pickerLimit: 'Up to 10 knowledge bases can be mounted per session.',
        pickerMountedOf: '{count}/{max} mounted',
        pickerNoResults: 'No matching knowledge base.',
        pickerManage: 'Manage knowledge bases',
        mountedPrefix: 'Front knowledge',
        mountedDocs: '{count} documents',
        changeBase: 'Manage mounted knowledge bases',
        detachBase: 'Unmount',
        mountedNone: 'No knowledge base mounted',
        mountAction: 'Mount',
        manageMounts: 'Manage',
        pickerBusy: 'Working…',
        unmounting: 'Unmounting…',
        discardDraft: 'You have unsaved changes. Discard them?',
        confirmReplace: 'Importing will replace {count} knowledge base(s) with the same ID: {names}. Continue?',
        errorNotFound: 'This knowledge base or document no longer exists. Refresh and try again.',
        errorFileTooLarge: 'The file exceeds the 20 MB limit.',
        errorUnsupported: 'Unsupported file format. Use TXT, Markdown, HTML, DOCX, DOC, PDF, or EPUB.',
        errorEmptyFile: 'The file is empty or was not included.',
        errorNoText: 'No extractable text was found. Scanned or image-only PDFs need OCR, which this plugin does not provide.',
        errorInvalidPdf: 'The PDF could not be read. It may be encrypted or damaged.',
        errorInvalidWord: 'The Word document could not be read. It may be encrypted or damaged.',
        errorInvalidEpub: 'The EPUB could not be read. It may be damaged or DRM-protected.',
        errorTooManyPages: 'The PDF has more than 5000 pages.',
        errorParserUnavailable: 'A document parser is unavailable. Check that the plugin dependencies are installed.',
        errorTooManyBases: 'The limit of 200 knowledge bases would be exceeded.',
        errorTooManyDocs: 'A knowledge base can contain at most 2000 documents.',
        errorTooManyMounted: 'A session can mount at most 10 knowledge bases.',
        errorArchiveTooLarge: 'The combined knowledge bases exceed the 512 MB archive limit. Remove some documents before exporting.',
        errorInvalidArchive: 'The selected file is not a valid DSH knowledge-base archive.',
        errorInvalidStore: 'The knowledge-base data file could not be read.',
        errorBadRequest: 'The request was malformed.',
        errorNotText: 'This file does not look like plain text.',
        errorInvalidSession: 'The session identifier is missing or invalid.',
        errorReadFile: 'The selected file could not be read.',
        errorNetwork: 'Could not reach the application. Try again.',
        errorGeneric: 'The operation failed. Try again.',
        noticeDismiss: 'Dismiss message',
        baseListAria: 'Knowledge base list',
        filePickerAria: 'Choose documents to import',
        archivePickerAria: 'Choose a knowledge-base archive',
      },
      zh: {
        panel: '知识库',
        commandLabel: '知识库',
        commandDescription: '为本会话挂载一个或多个知识库，作为前置知识。',
        subtitle: '导入资料，按会话挂载为前置知识。支持 TXT、Markdown、Word、PDF、EPUB。',
        newBase: '新建知识库',
        importAll: '导入知识库文件',
        exportAll: '导出全部',
        create: '创建',
        cancel: '取消',
        save: '保存更改',
        close: '关闭',
        retry: '重试',
        loading: '正在加载知识库…',
        noBasesTitle: '还没有知识库',
        noBasesBody: '先创建一个知识库并添加文档，再到任意会话的“+”菜单中把它挂载为前置知识。',
        createFirst: '新建知识库',
        importFirst: '导入知识库文件',
        baseSettings: '知识库设置',
        createBaseTitle: '新建知识库',
        createBaseHint: '起一个清晰的名称并填写简短说明，方便在会话中快速选择。',
        nameLabel: '名称',
        namePlaceholder: '例如：产品手册',
        descriptionLabel: '说明（可选）',
        descriptionPlaceholder: '这个知识库主要包含什么内容？',
        nameRequired: '请输入知识库名称。',
        nameTooLong: '名称最多 120 个字符。',
        descriptionTooLong: '说明最多 1000 个字符。',
        nameTaken: '已经有同名的知识库了。',
        saving: '正在保存…',
        creating: '正在创建…',
        saved: '更改已保存。',
        created: '知识库已创建，请在下方添加文档。',
        deletedBase: '知识库已删除。',
        docRemoved: '文档已移除。',
        documentsTitle: '文档内容',
        documentsHint: '在这里添加资料。重复导入同名文件会在原位置更新它。',
        docCount: '{count} 篇文档',
        baseMeta: '{docs} 篇文档 · {chars} 字符',
        docMeta: '{chars} 字符 · {parts} 个片段',
        updated: '更新于 {date}',
        emptyDocsTitle: '还没有文档',
        emptyDocsHint: '添加 TXT、Markdown、Word、PDF 或 EPUB 文档，为这个知识库填充内容。',
        dropTitle: '把文档拖到这里，或点击选择文件',
        dropHint: 'TXT、MD、DOCX、DOC、PDF、EPUB · 单个文件最大 20 MB',
        dropActive: '松开即可导入',
        remove: '移除',
        confirmRemove: '确认移除',
        truncated: '内容过长，已按长度上限截断',
        deleteBase: '删除知识库',
        deleteBaseTitle: '删除这个知识库？',
        deleteBaseBody: '“{name}”及其中的 {count} 篇文档将被移除，使用它的会话挂载也会一并解除。此操作无法撤销。',
        confirmDelete: '确认删除',
        deleting: '正在删除…',
        importDone: '已导入 {count} 篇文档。',
        importDoneWithUpdated: '已导入 {count} 篇文档，其中更新了 {updated} 篇同名文档。',
        importDoneWithErrors: '已导入 {count} 篇文档，另有 {failed} 个文件失败。',
        exportEmpty: '还没有可导出的知识库。',
        exported: '已导出全部 {count} 个知识库。',
        importedArchive: '已导入 {imported} 个知识库：新增 {added} 个、覆盖 {replaced} 个，共 {documents} 篇文档。',
        busyFiles: '正在解析文档 {current}/{total}：{name}',
        busyArchive: '正在导入知识库文件…',
        busyExport: '正在导出全部知识库…',
        busySave: '正在保存…',
        busyDelete: '正在删除…',
        busyRemoveDoc: '正在移除文档…',
        busyAttach: '正在挂载…',
        pickerTitle: '管理本会话的知识库',
        pickerDescription: '可以同时挂载多个知识库。点击某个知识库即可挂载或卸载；助手会根据每轮提问，从所有已挂载的知识库中检索相关资料。',
        pickerSearch: '搜索知识库…',
        pickerEmpty: '还没有知识库',
        pickerEmptyHint: '先创建知识库并导入文档，再回来挂载。',
        pickerCreate: '前往知识库',
        pickerNone: '全部卸载',
        pickerNoneHint: '从本会话移除全部知识库。',
        pickerCurrent: '已挂载',
        pickerDone: '完成',
        pickerLimit: '每个会话最多挂载 10 个知识库。',
        pickerMountedOf: '已挂载 {count}/{max}',
        pickerNoResults: '没有匹配的知识库。',
        pickerManage: '管理知识库',
        mountedPrefix: '前置知识',
        mountedDocs: '{count} 篇文档',
        changeBase: '管理已挂载的知识库',
        detachBase: '卸载',
        mountedNone: '未挂载知识库',
        mountAction: '挂载',
        manageMounts: '管理',
        pickerBusy: '处理中…',
        unmounting: '正在卸载…',
        discardDraft: '当前有未保存的更改，确定放弃吗？',
        confirmReplace: '导入会覆盖 {count} 个同 ID 的知识库：{names}。是否继续？',
        errorNotFound: '知识库或文档已不存在，请刷新后重试。',
        errorFileTooLarge: '文件超过 20 MB 限制。',
        errorUnsupported: '不支持该文件格式。请使用 TXT、Markdown、HTML、DOCX、DOC、PDF 或 EPUB。',
        errorEmptyFile: '文件为空或没有被发送。',
        errorNoText: '没有可提取的文字。扫描版或纯图片 PDF 需要 OCR，本插件不提供 OCR。',
        errorInvalidPdf: 'PDF 无法读取，可能已加密或损坏。',
        errorInvalidWord: 'Word 文档无法读取，可能已加密或损坏。',
        errorInvalidEpub: 'EPUB 无法读取，可能已损坏或受 DRM 保护。',
        errorTooManyPages: 'PDF 页数超过 5000 页限制。',
        errorParserUnavailable: '文档解析组件不可用，请检查插件依赖是否完整。',
        errorTooManyBases: '知识库数量将超过 200 个的上限。',
        errorTooManyDocs: '单个知识库最多包含 2000 篇文档。',
        errorTooManyMounted: '每个会话最多挂载 10 个知识库。',
        errorArchiveTooLarge: '全部知识库的总大小超过 512 MB 归档上限，请先移除部分文档再导出。',
        errorInvalidArchive: '所选文件不是有效的 DSH 知识库归档。',
        errorInvalidStore: '知识库数据文件无法读取。',
        errorBadRequest: '请求格式不正确。',
        errorNotText: '这个文件看起来不是纯文本。',
        errorInvalidSession: '会话标识缺失或无效。',
        errorReadFile: '无法读取所选文件。',
        errorNetwork: '无法连接到应用，请重试。',
        errorGeneric: '操作失败，请重试。',
        noticeDismiss: '关闭提示',
        baseListAria: '知识库列表',
        filePickerAria: '选择要导入的文档',
        archivePickerAria: '选择知识库文件',
      },
    }

    const CSS = `
.dshkb-page{height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-sizing:border-box}
.dshkb-page *,.dshkb-overlay *{box-sizing:border-box}
.dshkb-container{max-width:1120px;margin:0 auto;padding:28px 32px 56px}
.dshkb-header{display:flex;align-items:flex-start;gap:16px;margin-bottom:20px;flex-wrap:wrap}
.dshkb-heading{flex:1 1 320px;min-width:220px}
.dshkb-title{margin:0;font-size:24px;line-height:1.3;font-weight:600}
.dshkb-subtitle{margin:6px 0 0;font-size:13px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.dshkb-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.dshkb-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1;cursor:pointer;white-space:nowrap}
.dshkb-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.dshkb-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dshkb-btn:disabled{opacity:.5;cursor:default}
.dshkb-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.dshkb-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);opacity:.9}
.dshkb-btn-danger{background:transparent;border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-state-error-primary)}
.dshkb-btn-danger:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.dshkb-btn-danger-solid{background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base)}
.dshkb-btn-icon{min-width:34px;padding:0 8px;font-size:16px}
.dshkb-layout{display:grid;grid-template-columns:minmax(210px,270px) minmax(0,1fr);gap:18px;align-items:start}
.dshkb-sidebar{display:flex;flex-direction:column;gap:8px;min-width:0}
.dshkb-base{appearance:none;width:100%;text-align:left;padding:12px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px}
.dshkb-base:hover{background:var(--dsw-alias-bg-layer-2)}
.dshkb-base[data-active="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.dshkb-base:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dshkb-base-name{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshkb-base-meta{font-size:12px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshkb-card{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:20px;min-width:0}
.dshkb-card-head{display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap}
.dshkb-card-title{margin:0;font-size:16px;line-height:1.4;font-weight:600}
.dshkb-spacer{flex:1 1 auto}
.dshkb-field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
.dshkb-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.dshkb-input{width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:9px 11px;font:inherit;font-size:13px;line-height:1.5;outline:none}
.dshkb-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.72}
.dshkb-input:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}
.dshkb-textarea{min-height:76px;resize:vertical}
.dshkb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.dshkb-divider{border:0;height:1px;background:var(--dsw-alias-border-l1);margin:20px 0}
.dshkb-doc-list{display:flex;flex-direction:column;margin-bottom:14px}
.dshkb-doc{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dshkb-doc:last-child{border-bottom:0}
.dshkb-doc-info{flex:1 1 auto;min-width:0}
.dshkb-doc-name{font-size:13px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshkb-doc-meta{font-size:12px;color:var(--dsw-alias-label-secondary);margin-top:2px;line-height:1.5}
.dshkb-badge{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:40px;padding:3px 7px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600;text-transform:uppercase}
.dshkb-link{appearance:none;border:0;background:transparent;padding:4px 6px;border-radius:6px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.dshkb-link:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.dshkb-link:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dshkb-link-danger{color:var(--dsw-alias-state-error-primary)}
.dshkb-drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:20px 14px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;background:transparent;color:var(--dsw-alias-label-secondary);text-align:center;cursor:pointer;transition:border-color .15s ease,background .15s ease}
.dshkb-drop:hover,.dshkb-drop[data-drag="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.dshkb-drop:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dshkb-drop strong{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600}
.dshkb-drop span{font-size:12px;line-height:1.5}
.dshkb-drop-icon{color:var(--dsw-alias-label-secondary);display:flex;margin-bottom:2px}
.dshkb-notice{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.6;margin-bottom:14px}
.dshkb-notice-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.dshkb-notice-ok{border-color:var(--dsw-alias-state-success-primary)}
.dshkb-notice-error{border-color:var(--dsw-alias-state-error-primary)}
.dshkb-progress-box{margin-bottom:14px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
.dshkb-progress-label{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.5;margin-bottom:7px;overflow-wrap:anywhere}
.dshkb-progress{height:4px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.dshkb-progress > i{display:block;height:100%;background:var(--dsw-alias-brand-primary);border-radius:inherit;transition:width .2s ease}
.dshkb-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:46px 20px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.dshkb-empty-icon{color:var(--dsw-alias-label-secondary);display:flex;margin-bottom:2px}
.dshkb-empty h2{margin:0;font-size:16px;font-weight:600}
.dshkb-empty p{margin:0;font-size:13px;line-height:1.6;color:var(--dsw-alias-label-secondary);max-width:460px}
.dshkb-empty-actions{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
.dshkb-hint{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.5;margin:0 0 10px}
.dshkb-loading{font-size:13px;color:var(--dsw-alias-label-secondary);padding:22px 0}
.dshkb-hidden{display:none}
.dshkb-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 68%,transparent)}
.dshkb-modal{width:min(460px,100%);max-height:82vh;overflow:auto;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:20px;color:var(--dsw-alias-label-primary);outline:none}
.dshkb-modal h2{margin:0 0 8px;font-size:17px;font-weight:600}
.dshkb-modal p{margin:0 0 18px;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dshkb-modal-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
.dshkb-picker{width:min(540px,100%);max-height:min(82vh,660px);display:flex;flex-direction:column;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;color:var(--dsw-alias-label-primary);overflow:hidden;outline:none}
.dshkb-picker-head{display:flex;align-items:flex-start;gap:12px;padding:18px 18px 10px}
.dshkb-picker-head-icon{display:flex;flex:none;margin-top:2px;color:var(--dsw-alias-label-secondary)}
.dshkb-picker-head-text{flex:1 1 auto;min-width:0}
.dshkb-picker-title{margin:0;font-size:17px;line-height:1.4;font-weight:600}
.dshkb-picker-desc{margin:6px 0 0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.dshkb-picker-search{padding:4px 18px 10px}
.dshkb-picker-list{display:flex;flex-direction:column;gap:4px;padding:0 10px 12px;overflow:auto;min-height:72px;flex:1 1 auto}
.dshkb-option{appearance:none;display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:10px 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:inherit;font:inherit;cursor:pointer}
.dshkb-option:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.dshkb-option:disabled{opacity:.55;cursor:default}
.dshkb-option:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dshkb-option[data-active="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.dshkb-option-glyph{display:flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.dshkb-option-info{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto}
.dshkb-option-name{font-size:13px;font-weight:600;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshkb-option-meta{font-size:12px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshkb-option-current{flex:none;font-size:11px;font-weight:600;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.dshkb-picker-foot{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;padding:10px 18px 14px;border-top:1px solid var(--dsw-alias-border-l1)}
.dshkb-picker-foot-note{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);flex:1 1 160px;min-width:0}
.dshkb-picker-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:22px 18px 28px}
.dshkb-picker-empty h3{margin:0;font-size:15px;font-weight:600}
.dshkb-picker-empty p{margin:0 0 6px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);max-width:340px}
.dshkb-mountbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%;max-width:var(--dsh-composer-card-max-width,100%);margin:0 auto 6px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5;box-sizing:border-box}
.dshkb-mountbar-title{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;font-weight:600;color:var(--dsw-alias-label-primary)}
.dshkb-mountbar-list{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0;flex:1 1 auto}
.dshkb-mountbar-none{flex:1 1 auto;white-space:nowrap}
.dshkb-mountbar-chip{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:240px;padding:2px 5px 2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dshkb-mountbar-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshkb-mountbar-docs{color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dshkb-mountbar-remove{appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:none;width:18px;height:18px;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:1;cursor:pointer}
.dshkb-mountbar-remove:hover:not(:disabled){background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.dshkb-mountbar-remove:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dshkb-mountbar-remove:disabled{opacity:.5;cursor:default}
.dshkb-mountbar-action{appearance:none;border:0;background:transparent;padding:2px 6px;border-radius:6px;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;line-height:1.5;cursor:pointer;white-space:nowrap}
.dshkb-mountbar-action:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.dshkb-mountbar-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dshkb-mountbar-action:disabled{opacity:.5;cursor:default}
.dshkb-mountbar-error{flex:1 1 100%;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
@media (max-width:820px){
  .dshkb-container{padding:20px 18px 42px}
  .dshkb-layout{grid-template-columns:minmax(0,1fr)}
  .dshkb-sidebar{flex-direction:row;overflow-x:auto;padding-bottom:4px}
  .dshkb-base{min-width:190px;max-width:260px}
}
@media (prefers-reduced-motion:reduce){
  .dshkb-progress > i,.dshkb-drop{transition:none}
}
`

    /** Tiny observable snapshot store usable by the slot hook bridge. */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          value = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    /** Replace `{name}` placeholders with values. */
    function fmt(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (whole, key) => (values[key] === undefined ? whole : String(values[key])))
    }

    /** Thousands separators without depending on the app locale id. */
    function numberText(value) {
      return String(Math.max(0, Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    }

    /** Short date for metadata rows. */
    function dateText(value) {
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString()
    }

    /** Stable Host/client failure codes mapped to localized copy. */
    const ERROR_CODE_KEYS = {
      'name-required': 'nameRequired',
      'name-too-long': 'nameTooLong',
      'description-too-long': 'descriptionTooLong',
      'name-taken': 'nameTaken',
      'not-found': 'errorNotFound',
      'too-large': 'errorFileTooLarge',
      'unsupported-type': 'errorUnsupported',
      'empty-file': 'errorEmptyFile',
      'missing-file': 'errorEmptyFile',
      'file-name-required': 'errorEmptyFile',
      'no-text': 'errorNoText',
      'invalid-pdf': 'errorInvalidPdf',
      'invalid-word': 'errorInvalidWord',
      'invalid-epub': 'errorInvalidEpub',
      'too-many-pages': 'errorTooManyPages',
      'parser-unavailable': 'errorParserUnavailable',
      'too-many-bases': 'errorTooManyBases',
      'too-many-documents': 'errorTooManyDocs',
      'too-many-mounted': 'errorTooManyMounted',
      'archive-too-large': 'errorArchiveTooLarge',
      'invalid-archive': 'errorInvalidArchive',
      'invalid-store': 'errorInvalidStore',
      'bad-request': 'errorBadRequest',
      'not-text': 'errorNotText',
      'invalid-session': 'errorInvalidSession',
      'read-file': 'errorReadFile',
      'network': 'errorNetwork',
      'internal': 'errorGeneric',
    }

    /** Convert an error-like value to the plain shape kept in UI state. */
    function asErrorInfo(error) {
      return {
        code: typeof error?.code === 'string' ? error.code : undefined,
        message: typeof error?.message === 'string' && error.message !== '' ? error.message : String(error),
      }
    }

    /** Localize known failure codes; fall back to the original detail. */
    function errorText(t, error) {
      const key = typeof error?.code === 'string' ? ERROR_CODE_KEYS[error.code] : undefined
      if (key !== undefined) return t(key)
      return typeof error?.message === 'string' && error.message !== '' ? error.message : t('errorGeneric')
    }

    /**
     * Trap Tab inside an open dialog and restore focus to its trigger on close.
     * Escape runs the latest callback through a ref so busy-state changes do
     * not tear down and recreate the focus cycle.
     */
    function useDialogFocus(ref, active, onEscape) {
      const escapeRef = useRef(onEscape)
      escapeRef.current = onEscape
      useEffect(() => {
        if (!active) return
        const previous = document.activeElement
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            escapeRef.current?.()
            return
          }
          if (event.key !== 'Tab') return
          const root = ref.current
          if (root === null) return
          const focusable = Array.from(root.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          )).filter(element => element.getClientRects().length > 0)
          if (focusable.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const current = document.activeElement
          if (event.shiftKey) {
            if (current === first || current === root || !root.contains(current)) {
              event.preventDefault()
              last.focus()
            }
          } else if (current === last || !root.contains(current)) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          if (previous !== null && previous !== document.body && typeof previous.focus === 'function' && previous.isConnected) {
            try { previous.focus() } catch { /* the original trigger may have been removed */ }
          }
        }
      }, [active])
    }

    /** Stable inline glyph used for the command, page, and dock. */
    function BookGlyph({ size = 18, strokeWidth = 1.6 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z' }),
        h('path', { d: 'M20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5v-16Z' }),
        h('path', { d: 'M16 7.5h1.6M16 11h1.6', opacity: '.75' }),
      )
    }

    /** Menu row glyph; receives the host's IconProps shape. */
    function CommandIcon(props) {
      return h(BookGlyph, { size: props?.size ?? 18 })
    }

    /** Sidebar panel glyph; the sidebar owns the button and active color. */
    function SidebarIcon({ size = 20, active = false }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: active ? 1.9 : 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M4.5 5.8A2.3 2.3 0 0 1 6.8 3.5H11.5v15.8H6.8a2.3 2.3 0 0 0-2.3 2.2V5.8Z' }),
        h('path', { d: 'M19.5 5.8a2.3 2.3 0 0 0-2.3-2.3h-4.7v15.8h4.7a2.3 2.3 0 0 1 2.3 2.2V5.8Z' }),
        active ? h('path', { d: 'M7.6 7.8h1.6M7.6 11h1.6M14.8 7.8h1.6M14.8 11h1.6', opacity: '.8' }) : null,
      )
    }

    /** A local notice row with a close control. */
    function Notice({ notice, onDismiss, t }) {
      if (notice === null) return null
      return h('div', {
        className: `dshkb-notice ${notice.kind === 'error' ? 'dshkb-notice-error' : 'dshkb-notice-ok'}`,
        role: notice.kind === 'error' ? 'alert' : 'status',
      },
        h('span', { className: 'dshkb-notice-text' }, notice.text),
        h('button', {
          type: 'button', className: 'dshkb-link', 'aria-label': t('noticeDismiss'), onClick: onDismiss,
        }, '×'),
      )
    }

    /** Error/empty state with a retry button. */
    function ErrorState({ text, onRetry, t }) {
      return h('div', { className: 'dshkb-empty' },
        h('h2', null, t('panel')),
        h('p', { role: 'alert' }, text),
        h('div', { className: 'dshkb-empty-actions' },
          h('button', { type: 'button', className: 'dshkb-btn dshkb-btn-primary', onClick: onRetry }, t('retry')),
        ),
      )
    }

    /** Delete confirmation rendered above the whole application. */
    function DeleteDialog({ t, base, busy, onCancel, onConfirm }) {
      const dialogRef = useRef(null)
      useDialogFocus(dialogRef, true, () => { if (!busy) onCancel() })
      useEffect(() => { dialogRef.current?.focus() }, [])
      if (typeof document === 'undefined') return null
      const content = h('div', {
        className: 'dshkb-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !busy) onCancel() },
      },
        h('div', {
          ref: dialogRef, className: 'dshkb-modal', role: 'dialog', 'aria-modal': 'true',
          'aria-labelledby': 'dshkb-delete-title', tabIndex: -1,
        },
          h('style', null, CSS),
          h('h2', { id: 'dshkb-delete-title' }, t('deleteBaseTitle')),
          h('p', null, fmt(t('deleteBaseBody'), { name: base.name, count: base.documents.length })),
          h('div', { className: 'dshkb-modal-actions' },
            h('button', { type: 'button', className: 'dshkb-btn', onClick: onCancel, disabled: busy }, t('cancel')),
            h('button', { type: 'button', className: 'dshkb-btn dshkb-btn-danger-solid', onClick: onConfirm, disabled: busy },
              busy ? t('deleting') : t('confirmDelete')),
          ),
        ),
      )
      return ReactDOM.createPortal(content, document.body)
    }

    /**
     * Main sidebar panel: list on the left, selected knowledge base on the right.
     * It creates, renames, describes, removes bases, and adds/removes documents.
     */
    function KnowledgeBasePage(props) {
      const { t, actions } = props
      const state = props.useKbState(value => value)
      const bases = state.snapshot.knowledgeBases
      const busy = state.busy
      const [selectedId, setSelectedId] = useState(null)
      const [creating, setCreating] = useState(false)
      const [name, setName] = useState('')
      const [description, setDescription] = useState('')
      const [notice, setNotice] = useState(null)
      const [deleting, setDeleting] = useState(false)
      const [removeDocId, setRemoveDocId] = useState(null)
      const [dragOver, setDragOver] = useState(false)
      const fileInputRef = useRef(null)
      const archiveInputRef = useRef(null)
      const dropHint = h('span', { className: 'dshkb-drop-icon' }, h(BookGlyph, { size: 24 }))

      useEffect(() => { void actions.refresh() }, [])

      useEffect(() => {
        if (creating) return
        if (selectedId !== null && bases.some(base => base.id === selectedId)) return
        setSelectedId(bases[0]?.id ?? null)
        setRemoveDocId(null)
      }, [bases, selectedId, creating])

      const selected = bases.find(base => base.id === selectedId) ?? null
      const isDirty = selected !== null && !creating
        && (name.trim() !== selected.name || description.trim() !== selected.description)
      const createDirty = creating && (name.trim() !== '' || description.trim() !== '')
      const draftDirty = creating ? createDirty : isDirty
      const confirmDiscard = () => !draftDirty || (typeof window === 'undefined' || window.confirm(t('discardDraft')))

      useEffect(() => {
        if (selected !== null) {
          setName(selected.name)
          setDescription(selected.description)
          setRemoveDocId(null)
        } else {
          setName('')
          setDescription('')
        }
      }, [selectedId])

      useEffect(() => {
        if (!draftDirty || typeof window === 'undefined') return
        const onBeforeUnload = (event) => {
          event.preventDefault()
          event.returnValue = ''
        }
        window.addEventListener('beforeunload', onBeforeUnload)
        return () => window.removeEventListener('beforeunload', onBeforeUnload)
      }, [draftDirty])

      const selectBase = (base) => {
        if (busy) return
        if (!creating && base.id === selectedId) return
        if (!confirmDiscard()) return
        setCreating(false)
        setSelectedId(base.id)
        setName(base.name)
        setDescription(base.description)
        setNotice(null)
        setRemoveDocId(null)
      }

      const startCreate = () => {
        if (busy || !confirmDiscard()) return
        setCreating(true)
        setName('')
        setDescription('')
        setNotice(null)
      }

      const cancelCreate = () => {
        setCreating(false)
        setName(selected?.name ?? '')
        setDescription(selected?.description ?? '')
      }

      const handleCreate = async () => {
        setNotice(null)
        try {
          const created = await actions.createBase(name, description)
          setCreating(false)
          setSelectedId(created.id)
          setName(created.name)
          setDescription(created.description)
          setNotice({ kind: 'ok', text: t('created') })
        } catch (error) {
          setNotice({ kind: 'error', text: errorText(t, error) })
        }
      }

      const handleSave = async () => {
        if (selected === null) return
        setNotice(null)
        try {
          const saved = await actions.updateBase(selected.id, name, description)
          setName(saved.name)
          setDescription(saved.description)
          setNotice({ kind: 'ok', text: t('saved') })
        } catch (error) {
          setNotice({ kind: 'error', text: errorText(t, error) })
        }
      }

      const handleDelete = async () => {
        if (selected === null) return
        setNotice(null)
        try {
          await actions.deleteBase(selected.id)
          setDeleting(false)
          setNotice({ kind: 'ok', text: t('deletedBase') })
        } catch (error) {
          setDeleting(false)
          setNotice({ kind: 'error', text: errorText(t, error) })
        }
      }

      const handleFiles = async (fileList) => {
        if (selected === null) return
        const files = Array.from(fileList ?? [])
        if (files.length === 0) return
        setNotice(null)
        const result = await actions.importFiles(selected.id, files)
        const failures = result.failures ?? []
        if (result.imported > 0 && failures.length === 0) {
          setNotice({
            kind: 'ok',
            text: result.updated > 0
              ? fmt(t('importDoneWithUpdated'), { count: result.imported, updated: result.updated })
              : fmt(t('importDone'), { count: result.imported }),
          })
        } else if (result.imported > 0) {
          const detail = failures.map(item => `${item.name}：${item.message}`).join('；')
          setNotice({ kind: 'error', text: `${fmt(t('importDoneWithErrors'), { count: result.imported, failed: failures.length })} ${detail}` })
        } else if (failures.length > 0) {
          const detail = failures.map(item => `${item.name}：${item.message}`).join('；')
          setNotice({ kind: 'error', text: detail })
        }
      }

      const handleRemoveDocument = async (docId) => {
        if (selected === null) return
        if (removeDocId !== docId) {
          setRemoveDocId(docId)
          return
        }
        setNotice(null)
        try {
          await actions.deleteDocument(selected.id, docId)
          setRemoveDocId(null)
          setNotice({ kind: 'ok', text: t('docRemoved') })
        } catch (error) {
          setNotice({ kind: 'error', text: errorText(t, error) })
        }
      }

      const handleImportArchive = async (file) => {
        if (!file) return
        setNotice(null)
        try {
          const result = await actions.importArchiveFile(file)
          if (result?.cancelled === true) return
          setNotice({
            kind: 'ok',
            text: fmt(t('importedArchive'), {
              imported: result.imported, added: result.added, replaced: result.replaced, documents: result.documents,
            }),
          })
        } catch (error) {
          setNotice({ kind: 'error', text: errorText(t, error) })
        }
      }

      const handleExportAll = async () => {
        setNotice(null)
        try {
          const result = await actions.exportAll()
          if (result.count === 0) setNotice({ kind: 'error', text: t('exportEmpty') })
          else setNotice({ kind: 'ok', text: fmt(t('exported'), { count: result.count }) })
        } catch (error) {
          setNotice({ kind: 'error', text: errorText(t, error) })
        }
      }

      const progress = busy !== null && busy.total !== undefined
        ? Math.round(((Math.max(1, busy.current) - 1) / Math.max(1, busy.total)) * 100)
        : 50

      const busyLabel = busy === null ? ''
        : busy.kind === 'files' ? fmt(t('busyFiles'), { current: busy.current, total: busy.total, name: busy.name })
          : busy.kind === 'archive' ? t('busyArchive')
            : busy.kind === 'export' ? t('busyExport')
              : busy.kind === 'save' ? t('busySave')
                : busy.kind === 'delete' ? t('busyDelete')
                  : busy.kind === 'removeDoc' ? t('busyRemoveDoc')
                    : busy.kind === 'create' ? t('creating')
                      : busy.kind === 'attach' ? t('busyAttach')
                        : t('pickerBusy')

      const header = h('div', { className: 'dshkb-header' },
        h('div', { className: 'dshkb-heading' },
          h('h1', { className: 'dshkb-title' }, t('panel')),
          h('p', { className: 'dshkb-subtitle' }, t('subtitle')),
        ),
        h('div', { className: 'dshkb-actions' },
          h('button', {
            type: 'button', className: 'dshkb-btn', disabled: Boolean(busy),
            onClick: () => archiveInputRef.current?.click(),
          }, t('importAll')),
          h('button', {
            type: 'button', className: 'dshkb-btn', disabled: Boolean(busy) || bases.length === 0,
            onClick: handleExportAll,
          }, t('exportAll')),
          h('button', {
            type: 'button', className: 'dshkb-btn dshkb-btn-primary', disabled: Boolean(busy),
            onClick: startCreate,
          }, t('newBase')),
        ),
      )

      const hiddenInputs = h(React.Fragment, null,
        h('input', {
          ref: fileInputRef, className: 'dshkb-hidden', type: 'file', multiple: true,
          accept: '.txt,.text,.md,.markdown,.mdown,.mkdn,.rst,.log,.csv,.tsv,.json,.yml,.yaml,.xml,.html,.htm,.xhtml,.docx,.doc,.pdf,.epub',
          'aria-label': t('filePickerAria'),
          onChange: (event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            void handleFiles(files)
          },
        }),
        h('input', {
          ref: archiveInputRef, className: 'dshkb-hidden', type: 'file', accept: '.json,.dshkb,.dsh-kb,.dshkb.json',
          'aria-label': t('archivePickerAria'),
          onChange: (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            void handleImportArchive(file)
          },
        }),
      )

      const progressBox = busy === null ? null : h('div', { className: 'dshkb-progress-box' },
        h('div', { className: 'dshkb-progress-label', role: busy.kind === 'files' ? 'status' : 'status' }, busyLabel),
        busy.kind === 'files' ? h('div', {
          className: 'dshkb-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100,
          'aria-valuenow': progress, 'aria-label': busyLabel,
        }, h('i', { style: { width: `${progress}%` } })) : null,
      )

      const createSidebar = h('div', { className: 'dshkb-sidebar', role: 'group', 'aria-label': t('baseListAria') },
        bases.map(base => h('button', {
          key: base.id, type: 'button', className: 'dshkb-base', 'data-active': base.id === selectedId ? 'true' : 'false',
          'aria-pressed': base.id === selectedId, onClick: () => selectBase(base), disabled: Boolean(busy),
        },
          h('span', { className: 'dshkb-base-name' }, base.name),
          h('span', { className: 'dshkb-base-meta' }, fmt(t('baseMeta'), { docs: base.documentCount, chars: numberText(base.totalChars) })),
        )),
      )
      const createCard = h('div', { className: 'dshkb-card' },
        h('h2', { className: 'dshkb-card-title' }, t('createBaseTitle')),
        h('p', { className: 'dshkb-hint', style: { marginTop: '6px', marginBottom: '16px' } }, t('createBaseHint')),
        h('label', { className: 'dshkb-field' },
          h('span', { className: 'dshkb-label' }, t('nameLabel')),
          h('input', {
            className: 'dshkb-input', value: name, maxLength: 120, autoFocus: true, disabled: Boolean(busy),
            placeholder: t('namePlaceholder'), onChange: event => setName(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter' && !busy) void handleCreate() },
          }),
        ),
        h('label', { className: 'dshkb-field' },
          h('span', { className: 'dshkb-label' }, t('descriptionLabel')),
          h('textarea', {
            className: 'dshkb-input dshkb-textarea', value: description, maxLength: 1000, disabled: Boolean(busy),
            placeholder: t('descriptionPlaceholder'), onChange: event => setDescription(event.target.value),
          }),
        ),
        h('div', { className: 'dshkb-row' },
          h('button', {
            type: 'button', className: 'dshkb-btn dshkb-btn-primary', disabled: Boolean(busy),
            onClick: () => { void handleCreate() },
          }, busy?.kind === 'create' ? t('creating') : t('create')),
          h('button', { type: 'button', className: 'dshkb-btn', onClick: cancelCreate, disabled: Boolean(busy) }, t('cancel')),
        ),
      )

      let body
      if (!state.loaded && state.error === null) {
        body = h('div', { className: 'dshkb-card' }, h('div', { className: 'dshkb-loading' }, t('loading')))
      } else if (state.error !== null && bases.length === 0 && !creating) {
        body = h(ErrorState, { text: errorText(t, state.error), onRetry: () => { void actions.refresh() }, t })
      } else if (creating) {
        body = bases.length === 0 ? createCard : h('div', { className: 'dshkb-layout' }, createSidebar, createCard)
      } else if (bases.length === 0) {
        body = h('div', { className: 'dshkb-empty' },
          h('span', { className: 'dshkb-empty-icon' }, h(BookGlyph, { size: 34 })),
          h('h2', null, t('noBasesTitle')),
          h('p', null, t('noBasesBody')),
          h('div', { className: 'dshkb-empty-actions' },
            h('button', { type: 'button', className: 'dshkb-btn dshkb-btn-primary', onClick: startCreate, disabled: Boolean(busy) }, t('createFirst')),
            h('button', { type: 'button', className: 'dshkb-btn', onClick: () => archiveInputRef.current?.click(), disabled: Boolean(busy) }, t('importFirst')),
          ),
        )
      } else {
        const docs = selected?.documents ?? []
        body = h('div', { className: 'dshkb-layout' },
          h('div', { className: 'dshkb-sidebar', role: 'group', 'aria-label': t('baseListAria') },
            bases.map(base => h('button', {
              key: base.id, type: 'button', className: 'dshkb-base', 'data-active': base.id === selectedId ? 'true' : 'false',
              'aria-pressed': base.id === selectedId, onClick: () => selectBase(base),
              disabled: Boolean(busy),
            },
              h('span', { className: 'dshkb-base-name' }, base.name),
              h('span', { className: 'dshkb-base-meta' }, fmt(t('baseMeta'), { docs: base.documentCount, chars: numberText(base.totalChars) })),
            )),
          ),
          selected === null ? null : h('div', { className: 'dshkb-card' },
            h('div', { className: 'dshkb-card-head' },
              h('h2', { className: 'dshkb-card-title' }, t('baseSettings')),
              h('span', { className: 'dshkb-spacer' }),
              h('button', {
                type: 'button', className: 'dshkb-btn dshkb-btn-danger', disabled: Boolean(busy),
                onClick: () => { setDeleting(true) },
              }, t('deleteBase')),
            ),
            h('label', { className: 'dshkb-field' },
              h('span', { className: 'dshkb-label' }, t('nameLabel')),
              h('input', {
                className: 'dshkb-input', value: name, maxLength: 120, placeholder: t('namePlaceholder'), disabled: Boolean(busy),
                onChange: event => setName(event.target.value),
              }),
            ),
            h('label', { className: 'dshkb-field' },
              h('span', { className: 'dshkb-label' }, t('descriptionLabel')),
              h('textarea', {
                className: 'dshkb-input dshkb-textarea', value: description, maxLength: 1000, disabled: Boolean(busy),
                placeholder: t('descriptionPlaceholder'), onChange: event => setDescription(event.target.value),
              }),
            ),
            h('div', { className: 'dshkb-row' },
              h('button', {
                type: 'button', className: 'dshkb-btn dshkb-btn-primary',
                disabled: Boolean(busy) || !isDirty,
                onClick: () => { void handleSave() },
              }, busy?.kind === 'save' ? t('saving') : t('save')),
              h('span', { className: 'dshkb-base-meta' }, fmt(t('updated'), { date: dateText(selected.updatedAt) })),
            ),
            h('hr', { className: 'dshkb-divider' }),
            h('div', { className: 'dshkb-row', style: { marginBottom: '4px' } },
              h('h3', { className: 'dshkb-card-title', style: { fontSize: '14px' } }, t('documentsTitle')),
              h('span', { className: 'dshkb-badge', style: { textTransform: 'none' } }, fmt(t('docCount'), { count: docs.length })),
            ),
            h('p', { className: 'dshkb-hint' }, t('documentsHint')),
            docs.length === 0
              ? h('div', { className: 'dshkb-empty', style: { padding: '26px 18px', marginBottom: '14px' } },
                h('h2', { style: { fontSize: '14px' } }, t('emptyDocsTitle')),
                h('p', null, t('emptyDocsHint')),
              )
              : h('div', { className: 'dshkb-doc-list' },
                docs.map(doc => h('div', { key: doc.id, className: 'dshkb-doc' },
                  h('span', { className: 'dshkb-badge' }, doc.ext || doc.kind || 'file'),
                  h('div', { className: 'dshkb-doc-info' },
                    h('div', { className: 'dshkb-doc-name', title: doc.name }, doc.name),
                    h('div', { className: 'dshkb-doc-meta' },
                      fmt(t('docMeta'), { chars: numberText(doc.chars), parts: doc.chunkCount }),
                      doc.truncated ? ` · ${t('truncated')}` : '',
                    ),
                  ),
                  h('button', {
                    type: 'button', className: `dshkb-link ${removeDocId === doc.id ? 'dshkb-link-danger' : ''}`,
                    'aria-label': `${removeDocId === doc.id ? t('confirmRemove') : t('remove')}: ${doc.name}`,
                    disabled: Boolean(busy), onClick: () => { void handleRemoveDocument(doc.id) },
                  }, removeDocId === doc.id ? t('confirmRemove') : t('remove')),
                )),
              ),
            h('div', {
              className: 'dshkb-drop', role: 'button', tabIndex: 0, 'data-drag': dragOver ? 'true' : 'false',
              'aria-disabled': Boolean(busy) || undefined,
              onClick: () => { if (!busy) fileInputRef.current?.click() },
              onKeyDown: (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  if (!busy) fileInputRef.current?.click()
                }
              },
              onDragOver: (event) => {
                event.preventDefault()
                if (!busy) setDragOver(true)
              },
              onDragLeave: () => { setDragOver(false) },
              onDrop: (event) => {
                event.preventDefault()
                setDragOver(false)
                if (!busy) void handleFiles(event.dataTransfer?.files)
              },
            },
              dropHint,
              h('strong', null, dragOver ? t('dropActive') : t('dropTitle')),
              h('span', null, t('dropHint')),
            ),
          ),
        )
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        hiddenInputs,
        h('div', { className: 'dshkb-page' },
          h('div', { className: 'dshkb-container' },
            header,
            progressBox,
            state.error !== null && bases.length > 0 ? h('div', {
              className: 'dshkb-notice dshkb-notice-error', role: 'alert',
            },
              h('span', { className: 'dshkb-notice-text' }, errorText(t, state.error)),
              h('button', { type: 'button', className: 'dshkb-link', onClick: () => { void actions.refresh() } }, t('retry')),
            ) : null,
            h(Notice, { notice, onDismiss: () => setNotice(null), t }),
            body,
          ),
        ),
        deleting && selected !== null ? h(DeleteDialog, {
          t, base: selected, busy: busy?.kind === 'delete', onCancel: () => setDeleting(false), onConfirm: () => { void handleDelete() },
        }) : null,
      )
    }

    /** Composer "+" picker for mounting any number of knowledge bases on a session. */
    function KnowledgePicker(props) {
      const { t, actions, goToPanel } = props
      const picker = props.usePickerState(value => value)
      const state = props.useKbState(value => value)
      const bases = state.snapshot.knowledgeBases
      const [query, setQuery] = useState('')
      const [error, setError] = useState(null)
      const [workingId, setWorkingId] = useState(null)
      const searchRef = useRef(null)
      const pickerRef = useRef(null)
      useDialogFocus(pickerRef, picker.open, () => { if (workingId === null) actions.closePicker() })

      useEffect(() => {
        if (!picker.open) return
        setQuery('')
        setError(null)
        setWorkingId(null)
        void actions.refresh()
        const timer = setTimeout(() => { (searchRef.current ?? pickerRef.current)?.focus() }, 30)
        return () => clearTimeout(timer)
      }, [picker.open, picker.sessionId])

      if (!picker.open) return null
      const sessionId = picker.sessionId
      const mountedRaw = typeof sessionId === 'string' ? state.snapshot.attachments[sessionId] : []
      const mountedIds = Array.isArray(mountedRaw) ? mountedRaw : mountedRaw ? [mountedRaw] : []
      const mountedSet = new Set(mountedIds)
      const mountedCount = bases.filter(base => mountedSet.has(base.id)).length
      const normalized = query.trim().toLocaleLowerCase()
      const filtered = normalized === '' ? bases : bases.filter(base =>
        base.name.toLocaleLowerCase().includes(normalized) || base.description.toLocaleLowerCase().includes(normalized))
      const loading = !state.loaded && state.error === null
      const atLimit = mountedCount >= 10

      const toggle = async (kbId) => {
        if (workingId !== null || typeof sessionId !== 'string') return
        setWorkingId(kbId)
        setError(null)
        try {
          if (mountedSet.has(kbId)) await actions.detachBase(sessionId, kbId)
          else await actions.attachBase(sessionId, kbId)
        } catch (failure) {
          setError(errorText(t, failure))
        } finally {
          setWorkingId(null)
        }
      }

      const unmountAll = async () => {
        if (workingId !== null || typeof sessionId !== 'string' || mountedCount === 0) return
        setWorkingId('__all__')
        setError(null)
        try {
          await actions.detachBase(sessionId, null)
        } catch (failure) {
          setError(errorText(t, failure))
        } finally {
          setWorkingId(null)
        }
      }

      const option = (base) => {
        const isCurrent = mountedSet.has(base.id)
        const blockedByLimit = atLimit && !isCurrent
        return h('button', {
          key: base.id, type: 'button', className: 'dshkb-option', 'data-active': isCurrent ? 'true' : 'false',
          'aria-pressed': isCurrent, disabled: workingId !== null || blockedByLimit,
          onClick: () => { void toggle(base.id) },
        },
          h('span', { className: 'dshkb-option-glyph' }, h(BookGlyph, { size: 16 })),
          h('span', { className: 'dshkb-option-info' },
            h('span', { className: 'dshkb-option-name' }, base.name),
            h('span', { className: 'dshkb-option-meta' }, base.description.trim() !== ''
              ? base.description
              : fmt(t('baseMeta'), { docs: base.documentCount, chars: numberText(base.totalChars) })),
          ),
          isCurrent ? h('span', { className: 'dshkb-option-current' }, t('pickerCurrent')) : null,
          workingId === base.id ? h('span', { className: 'dshkb-option-meta' }, t('pickerBusy')) : null,
        )
      }

      const dialog = h('div', {
        className: 'dshkb-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget && workingId === null) actions.closePicker() },
      },
        h('div', {
          ref: pickerRef,
          className: 'dshkb-picker', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dshkb-picker-title', tabIndex: -1,
        },
          h('div', { className: 'dshkb-picker-head' },
            h('span', { className: 'dshkb-picker-head-icon' }, h(BookGlyph, { size: 22 })),
            h('div', { className: 'dshkb-picker-head-text' },
              h('h2', { id: 'dshkb-picker-title', className: 'dshkb-picker-title' }, t('pickerTitle')),
              h('p', { className: 'dshkb-picker-desc' }, t('pickerDescription')),
            ),
            h('button', {
              type: 'button', className: 'dshkb-btn dshkb-btn-icon', 'aria-label': t('close'),
              disabled: workingId !== null, onClick: actions.closePicker,
            }, '×'),
          ),
          bases.length > 0 ? h('div', { className: 'dshkb-picker-search' },
            h('input', {
              ref: searchRef, className: 'dshkb-input', value: query, placeholder: t('pickerSearch'),
              'aria-label': t('pickerSearch'), onChange: event => setQuery(event.target.value),
            }),
          ) : null,
          error !== null ? h('div', { style: { padding: '0 18px 10px' } },
            h('div', { className: 'dshkb-notice dshkb-notice-error', role: 'alert', style: { marginBottom: 0 } },
              h('span', { className: 'dshkb-notice-text' }, error)),
          ) : null,
          state.error !== null ? h('div', { style: { padding: '0 18px 10px' } },
            h('div', { className: 'dshkb-notice dshkb-notice-error', role: 'alert', style: { marginBottom: 0 } },
              h('span', { className: 'dshkb-notice-text' }, errorText(t, state.error)),
              h('button', { type: 'button', className: 'dshkb-link', onClick: () => { void actions.refresh() } }, t('retry')),
            ),
          ) : null,
          loading
            ? h('div', { className: 'dshkb-picker-empty' }, h('p', { style: { margin: 0, padding: '8px 0' } }, t('loading')))
            : bases.length === 0 && state.error !== null
              ? h('div', { style: { minHeight: '12px' } })
              : bases.length === 0
                ? h('div', { className: 'dshkb-picker-empty' },
                  h('span', { className: 'dshkb-empty-icon' }, h(BookGlyph, { size: 32 })),
                  h('h3', null, t('pickerEmpty')),
                  h('p', null, t('pickerEmptyHint')),
                  h('button', { type: 'button', className: 'dshkb-btn dshkb-btn-primary', onClick: goToPanel }, t('pickerCreate')),
                )
                : h(React.Fragment, null,
                  h('div', { className: 'dshkb-picker-list' },
                    filtered.map(option),
                    filtered.length === 0 ? h('div', { className: 'dshkb-picker-empty', style: { padding: '18px 12px' } },
                      h('p', { style: { margin: 0 } }, t('pickerNoResults')),
                    ) : null,
                  ),
                  atLimit ? h('div', {
                    style: { padding: '0 18px 6px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 },
                  }, t('pickerLimit')) : null,
                  h('div', { className: 'dshkb-picker-foot' },
                    h('span', { className: 'dshkb-picker-foot-note' }, fmt(t('pickerMountedOf'), { count: mountedCount, max: 10 })),
                    mountedCount > 0 ? h('button', {
                      type: 'button', className: 'dshkb-link', disabled: workingId !== null,
                      onClick: () => { void unmountAll() },
                    }, workingId === '__all__' ? t('pickerBusy') : t('pickerNone')) : null,
                    h('span', { className: 'dshkb-spacer' }),
                    h('button', {
                      type: 'button', className: 'dshkb-link', disabled: workingId !== null,
                      onClick: goToPanel,
                    }, t('pickerManage')),
                    h('button', {
                      type: 'button', className: 'dshkb-btn dshkb-btn-primary', disabled: workingId !== null,
                      onClick: actions.closePicker,
                    }, t('pickerDone')),
                  ),
                ),
        ),
      )
      return ReactDOM.createPortal(h(React.Fragment, null, h('style', null, CSS), dialog), document.body)
    }

    /** Persistent bar above the composer listing every mounted knowledge base. */
    function MountedKnowledgeBar(props) {
      const { t, actions, sessionId } = props
      const state = props.useKbState(value => value)
      const [workingId, setWorkingId] = useState(null)
      const [failure, setFailure] = useState(null)
      useEffect(() => {
        if (failure === null) return
        const timer = setTimeout(() => setFailure(null), 8000)
        return () => clearTimeout(timer)
      }, [failure])
      if (typeof sessionId !== 'string') return null
      const raw = state.snapshot.attachments[sessionId]
      const mountedIds = Array.isArray(raw) ? raw : raw ? [raw] : []
      const bases = mountedIds
        .map(id => state.snapshot.knowledgeBases.find(base => base.id === id))
        .filter(Boolean)
      const working = workingId !== null
      const detach = async (kbId) => {
        if (working) return
        setWorkingId(kbId ?? '__all__')
        setFailure(null)
        try {
          await actions.detachBase(sessionId, kbId)
        } catch (error) {
          setFailure(errorText(t, error))
        } finally {
          setWorkingId(null)
        }
      }
      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'dshkb-mountbar', role: 'group', 'aria-label': t('mountedPrefix') },
          h('span', { className: 'dshkb-mountbar-title' }, h(BookGlyph, { size: 14 }), t('mountedPrefix')),
          bases.length === 0
            ? h('span', { className: 'dshkb-mountbar-none' }, t('mountedNone'))
            : h('div', { className: 'dshkb-mountbar-list' },
              bases.map(base => h('span', { key: base.id, className: 'dshkb-mountbar-chip' },
                h('span', { className: 'dshkb-mountbar-name', title: base.name }, base.name),
                h('span', { className: 'dshkb-mountbar-docs' }, `· ${fmt(t('mountedDocs'), { count: base.documentCount })}`),
                h('button', {
                  type: 'button', className: 'dshkb-mountbar-remove', title: t('detachBase'),
                  'aria-label': `${t('detachBase')}: ${base.name}`, disabled: working,
                  onClick: () => { void detach(base.id) },
                }, '×'),
              )),
            ),
          h('button', {
            type: 'button', className: 'dshkb-mountbar-action', disabled: working,
            onClick: () => actions.openPicker(sessionId),
          }, working ? t('pickerBusy') : bases.length === 0 ? t('mountAction') : t('manageMounts')),
          failure !== null ? h('span', { className: 'dshkb-mountbar-error', role: 'alert' }, failure) : null,
        ),
      )
    }

    return {
      inject: ['locale', 'slots'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), 'knowledge-base: dictionaries')
        const t = ctx.locale.bind(NS)

        const kbStore = createStore({
          loaded: false, loading: false, error: null,
          snapshot: { knowledgeBases: [], attachments: {} },
          busy: null,
        })
        const pickerStore = createStore({ open: false, sessionId: null })

        const patch = (changes) => { kbStore.set({ ...kbStore.getSnapshot(), ...changes }) }

        const codedError = (code, message) => {
          const error = new Error(message)
          error.code = code
          return error
        }

        const parseReply = async (response, tooLargeCode = 'too-large') => {
          let data = null
          try { data = await response.json() } catch { data = null }
          if (!response.ok || data === null || data.ok !== true) {
            const error = new Error(data?.message || `HTTP ${response.status}`)
            error.code = data?.code ?? (response.status === 413 ? tooLargeCode : undefined)
            throw error
          }
          return data
        }

        const call = async (action, payload = {}) => {
          let response
          try {
            response = await fetch(ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ action, ...payload }),
            })
          } catch (error) {
            throw codedError('network', t('errorNetwork'))
          }
          return parseReply(response, 'too-large')
        }

        const callArchive = async (body) => {
          let response
          try {
            response = await fetch(ARCHIVE_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              credentials: 'same-origin',
              body,
            })
          } catch (error) {
            throw codedError('network', t('errorNetwork'))
          }
          return parseReply(response, 'archive-too-large')
        }

        const acceptSnapshot = (snapshot) => {
          if (snapshot !== undefined) patch({ snapshot, loaded: true, error: null })
        }

        const refresh = async () => {
          patch({ loading: true, error: null })
          try {
            const data = await call('list')
            patch({ snapshot: data.snapshot, loaded: true, loading: false, error: null })
            return true
          } catch (error) {
            patch({ loading: false, error: asErrorInfo(error) })
            return false
          }
        }

        const createBase = async (name, description) => {
          const clean = typeof name === 'string' ? name.trim() : ''
          if (clean === '') throw codedError('name-required', t('nameRequired'))
          if (clean.length > 120) throw codedError('name-too-long', t('nameTooLong'))
          if (typeof description === 'string' && description.trim().length > 1000) throw codedError('description-too-long', t('descriptionTooLong'))
          patch({ busy: { kind: 'create' } })
          try {
            const data = await call('create', { name: clean, description: description ?? '' })
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const updateBase = async (id, name, description) => {
          const clean = typeof name === 'string' ? name.trim() : ''
          if (clean === '') throw codedError('name-required', t('nameRequired'))
          if (clean.length > 120) throw codedError('name-too-long', t('nameTooLong'))
          if (typeof description === 'string' && description.trim().length > 1000) throw codedError('description-too-long', t('descriptionTooLong'))
          patch({ busy: { kind: 'save' } })
          try {
            const data = await call('update', { id, name: clean, description: description ?? '' })
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const deleteBase = async (id) => {
          patch({ busy: { kind: 'delete' } })
          try {
            const data = await call('delete', { id })
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const deleteDocument = async (kbId, docId) => {
          patch({ busy: { kind: 'removeDoc' } })
          try {
            const data = await call('deleteDocument', { kbId, docId })
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const attachBase = async (sessionId, kbId) => {
          patch({ busy: { kind: 'attach' } })
          try {
            const data = await call('attach', { sessionId, kbId })
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const detachBase = async (sessionId, kbId) => {
          patch({ busy: { kind: 'attach' } })
          try {
            const data = await call('detach', { sessionId, kbId: kbId ?? null })
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const readBase64 = (file) => new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => {
            const result = String(reader.result ?? '')
            const comma = result.indexOf(',')
            resolve(comma >= 0 ? result.slice(comma + 1) : result)
          }
          reader.onerror = () => reject(codedError('read-file', t('errorReadFile')))
          reader.readAsDataURL(file)
        })

        const importFiles = async (kbId, files) => {
          const failures = []
          let imported = 0
          let updated = 0
          for (let index = 0; index < files.length; index += 1) {
            const file = files[index]
            patch({ busy: { kind: 'files', current: index + 1, total: files.length, name: file.name } })
            try {
              if (file.size > MAX_BASE_FILE_BYTES) {
                throw codedError('too-large', t('errorFileTooLarge'))
              }
              const dataBase64 = await readBase64(file)
              const data = await call('importFile', { kbId, name: file.name, dataBase64 })
              acceptSnapshot(data.snapshot)
              imported += 1
              if (data.result?.replaced === true) updated += 1
            } catch (error) {
              failures.push({ name: file.name, message: errorText(t, error) })
            }
          }
          patch({ busy: null })
          return { imported, updated, failures }
        }

        const importArchiveFile = async (file) => {
          if (file === null || file === undefined) throw codedError('invalid-archive', t('errorInvalidArchive'))
          if (file.size > MAX_ARCHIVE_BYTES) throw codedError('archive-too-large', t('errorArchiveTooLarge'))
          patch({ busy: { kind: 'archive' } })
          try {
            let text
            try { text = await file.text() } catch { throw codedError('read-file', t('errorReadFile')) }
            let archive
            try { archive = JSON.parse(text) } catch { throw codedError('invalid-archive', t('errorInvalidArchive')) }
            if (archive === null || typeof archive !== 'object' || archive.format !== 'dsh-knowledge-base-archive'
              || archive.version !== 1 || !Array.isArray(archive.knowledgeBases)) {
              throw codedError('invalid-archive', t('errorInvalidArchive'))
            }
            const existingIds = new Set(kbStore.getSnapshot().snapshot.knowledgeBases.map(base => base.id))
            const replacedNames = archive.knowledgeBases
              .filter(item => item !== null && typeof item === 'object' && existingIds.has(item.id)
                && typeof item.name === 'string' && item.name.trim() !== '')
              .map(item => item.name.trim())
            if (replacedNames.length > 0 && typeof window !== 'undefined') {
              const shown = replacedNames.slice(0, 3).join(', ') + (replacedNames.length > 3 ? '…' : '')
              if (!window.confirm(fmt(t('confirmReplace'), { count: replacedNames.length, names: shown }))) {
                return { cancelled: true }
              }
            }
            const data = await callArchive(new Blob([text], { type: 'application/json' }))
            acceptSnapshot(data.snapshot)
            return data.result
          } finally { patch({ busy: null }) }
        }

        const exportAll = async () => {
          const count = kbStore.getSnapshot().snapshot.knowledgeBases.length
          if (count === 0) return { count: 0 }
          patch({ busy: { kind: 'export' } })
          try {
            const data = await call('export')
            const filename = typeof data.filename === 'string' && data.filename !== '' ? data.filename : 'dsh-knowledge-bases.json'
            const blob = new Blob([JSON.stringify(data.archive, null, 2)], { type: 'application/json;charset=utf-8' })
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = filename
            anchor.style.display = 'none'
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
            setTimeout(() => { URL.revokeObjectURL(url) }, 2000)
            return { count: data.archive.knowledgeBases.length, filename }
          } finally { patch({ busy: null }) }
        }

        const actions = {
          refresh, createBase, updateBase, deleteBase, deleteDocument, attachBase, detachBase,
          importFiles, importArchiveFile, exportAll,
          openPicker: (sessionId) => { pickerStore.set({ open: true, sessionId }) },
          closePicker: () => { pickerStore.set({ open: false, sessionId: null }) },
        }

        const goToPanel = () => {
          pickerStore.set({ open: false, sessionId: null })
          ctx.get('layout')?.selectPanel(PANEL_ID)
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 20, label: () => t('panel'),
        }, SidebarIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
          inject: () => ({ hooks: { kbState: kbStore }, actions }),
        }, KnowledgeBasePage))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'knowledge-base-mounted', order: 12, locale: NS,
          inject: () => ({ hooks: { kbState: kbStore }, actions }),
        }, MountedKnowledgeBar))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'knowledge-base.picker', order: 40, locale: NS,
          inject: () => ({ hooks: { kbState: kbStore, pickerState: pickerStore }, actions, goToPanel }),
        }, KnowledgePicker))

        ctx.inject(['commandUi'], (scope) => {
          scope.effect(() => scope.commandUi.register({
            name: 'knowledge',
            label: () => t('commandLabel'),
            description: () => t('commandDescription'),
            icon: CommandIcon,
            available: session => typeof session?.sessionId === 'string',
            ui: {
              kind: 'action',
              run: (session) => { actions.openPicker(session.sessionId) },
            },
          }), 'knowledge-base: composer command')
        })

        void refresh()
      },
    }
  },
})
