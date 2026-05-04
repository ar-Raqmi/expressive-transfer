import React, { useState, useRef, useEffect } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { motion, AnimatePresence } from 'motion/react';
import { UploadCloud, CheckCircle2, Copy, Download, Share2, CornerDownRight, XCircle, Settings, Camera, MoveRight, ChevronRight, File as FileIcon, ShieldCheck, History, Trash2, Clock, ExternalLink, Eye, EyeOff, Layers, Plus, Image as ImageIcon, AudioLines, Video, FileText, Archive, Play, Pause, Volume2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import ReactMarkdown from 'react-markdown';
import JSZip from 'jszip';
import { api } from '@/convex/_generated/api';

export default function App() {
  const [fileIdToView, setFileIdToView] = useState<string | null>(null);
  const [batchIdToView, setBatchIdToView] = useState<string | null>(null);

  useEffect(() => {
    // Check if we are viewing a shared file link or batch link
    const params = new URLSearchParams(window.location.search);
    const f = params.get('f');
    const b = params.get('b');
    if (f) {
      setFileIdToView(f);
    } else if (b) {
      setBatchIdToView(b);
    }
  }, []);

  const hasConvexUrl = !!(import.meta as any).env.VITE_CONVEX_URL;

  if (!hasConvexUrl) {
    return <SetupScreen />;
  }

  if (fileIdToView) {
    return <ViewShareScreen fileId={fileIdToView} />;
  }

  if (batchIdToView) {
    return <ViewBatchScreen batchId={batchIdToView} />;
  }

  return <UploadScreen />;
}

function SetupScreen() {
  return (
    <div className="w-full min-h-screen flex items-center justify-center p-6 bg-surface">
      <motion.div 
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", bounce: 0.5 }}
        className="max-w-md w-full bg-surface-container rounded-[32px] p-8 text-center shadow-xl shadow-primary/10"
      >
        <div className="w-16 h-16 bg-primary-container text-primary-dark rounded-full mx-auto flex items-center justify-center mb-6">
          <Settings size={32} />
        </div>
        <h2 className="text-2xl font-bold mb-4 text-on-surface">Setup Needed</h2>
        <p className="text-gray-600 mb-6 font-medium">
          To use this app, you must add your Convex configuration:
        </p>
        <div className="space-y-3 text-left mb-8 font-mono text-sm">
          <div className="bg-white p-3 rounded-2xl border border-primary-container">
            <p className="text-primary-dark font-bold mb-1">VITE_CONVEX_URL</p>
            <p className="text-gray-400 break-all text-xs">https://your-project.convex.cloud</p>
          </div>
          <div className="bg-white p-3 rounded-2xl border border-primary-container">
            <p className="text-primary-dark font-bold mb-1">CONVEX_DEPLOY_KEY</p>
            <p className="text-gray-400 break-all text-xs text-[10px]">Required to push functions</p>
          </div>
        </div>
        <p className="text-xs text-gray-500 italic">
          If you have already pushed your functions via <code className="bg-gray-100 px-1 rounded">npx convex deploy</code> locally, only the URL is required.
        </p>
      </motion.div>
    </div>
  );
}

function UploadScreen() {
  const [files, setFiles] = useState<File[]>([]);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [step, setStep] = useState<'drop' | 'config' | 'uploading' | 'share'>('drop');
  const [shareId, setShareId] = useState<string | null>(null);
  const [isBatch, setIsBatch] = useState(false);
  const [expireHours, setExpireHours] = useState<number>(24);
  const [isDragActive, setIsDragActive] = useState(false);
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [transferMode, setTransferMode] = useState<'file' | 'text'>('file');
  const [textMode, setTextMode] = useState<'markdown' | 'raw'>('markdown');
  const [textContent, setTextContent] = useState('');
  const [isTextTransfer, setIsTextTransfer] = useState(false);

  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);
  const createBatch = useMutation(api.files.createBatch);

  useEffect(() => {
    const saved = localStorage.getItem('transfer_history');
    if (saved) {
      try {
        setHistoryIds(JSON.parse(saved));
      } catch (e) {
        setHistoryIds([]);
      }
    }
  }, []);

  const addToHistory = (id: string, type: 'f' | 'b') => {
    const historyItem = `${type}:${id}`;
    const updated = [historyItem, ...historyIds.filter(hid => hid !== historyItem)].slice(0, 10);
    setHistoryIds(updated);
    localStorage.setItem('transfer_history', JSON.stringify(updated));
  };

  const removeFromHistory = (id: string) => {
    const updated = historyIds.filter(hid => hid !== id);
    setHistoryIds(updated);
    localStorage.setItem('transfer_history', JSON.stringify(updated));
  };

  const handleReShare = (id: string) => {
    setShareId(id);
    setStep('share');
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setIsTextTransfer(false);
      const newFiles = Array.from(e.dataTransfer.files);
      setFiles(newFiles);
      setStep('config');
    }
  };
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setIsTextTransfer(false);
      const newFiles = Array.from(e.target.files);
      setFiles(newFiles);
      setStep('config');
    }
  };

  const handleTextSubmit = () => {
    if (!textContent.trim()) return;
    const ext = textMode === 'markdown' ? 'md' : 'txt';
    const mime = textMode === 'markdown' ? 'text/markdown' : 'text/plain';
    const textFile = new File([textContent], `Snippet.${ext}`, { type: mime });
    setIsTextTransfer(true);
    setFiles([textFile]);
    setStep('config');
  };

  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: number }>({});
  const [totalProgress, setTotalProgress] = useState(0);

  const handleUpload = async () => {
    if (files.length === 0) return;
    setStep('uploading');
    setUploadProgress({});
    setTotalProgress(0);
    
    try {
      const uploadedFileIds: any[] = [];
      const totalFiles = files.length;
      
      for (let i = 0; i < totalFiles; i++) {
        const file = files[i];
        const postUrl = await (generateUploadUrl() as Promise<string>);
        
        const storageId = await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", postUrl);
          xhr.setRequestHeader("Content-Type", file.type);
          
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const filePercent = (event.loaded / event.total) * 100;
              setUploadProgress(prev => ({ ...prev, [file.name]: filePercent }));
              
              // Calculate overall progress: (completed files + current file progress) / total files
              const overall = ((i + (event.loaded / event.total)) / totalFiles) * 100;
              setTotalProgress(overall);
            }
          };
          
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                const response = JSON.parse(xhr.responseText);
                resolve(response.storageId);
              } catch (e) {
                reject(new Error("Failed to parse storage response"));
              }
            } else {
              reject(new Error(`Storage upload failed with status ${xhr.status}`));
            }
          };
          
          xhr.onerror = () => reject(new Error("Network error during upload"));
          xhr.send(file);
        });

        const fileId = await (saveFile({
          storageId: storageId as any,
          name: file.name,
          size: file.size,
          type: file.type,
          expiresAt: Date.now() + expireHours * 60 * 60 * 1000,
          isTextSnippet: isTextTransfer,
          textMode: isTextTransfer ? textMode : undefined,
        }) as Promise<string>);
        
        uploadedFileIds.push(fileId);
        setTotalProgress(((i + 1) / totalFiles) * 100);
      }
      
      if (files.length > 1 || isBatch) {
        const batchIdVal = await (createBatch({
          name: files.length > 1 ? `Batch of ${files.length} files` : files[0].name,
          fileIds: uploadedFileIds as any,
          expiresAt: Date.now() + expireHours * 60 * 60 * 1000,
        }) as Promise<string>);
        
        addToHistory(batchIdVal, 'b');
        setShareId(`b:${batchIdVal}`);
      } else {
        const fileId = uploadedFileIds[0];
        addToHistory(fileId, 'f');
        setShareId(`f:${fileId}`);
      }
      
      setStep('share');
    } catch (e: any) {
      console.error(e);
      alert("Error uploading: " + (e.message || "Unknown error"));
      setStep('config');
    }
  };

  const reset = () => {
    setFiles([]);
    setShareId(null);
    setStep('drop');
    setTextContent('');
    setIsBatch(false);
  };

  return (
    <div className="w-full min-h-screen flex items-center justify-center p-6 sm:p-12 relative overflow-hidden">
      {/* Background blobs for expressive feel */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-primary-container/40 blur-3xl" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-secondary-container/40 blur-3xl" />
      
      <div className="w-full max-w-lg relative z-10">
        <div className="mb-8 text-center sm:text-left">
          <h1 className="text-4xl font-extrabold tracking-tight mb-2 text-on-surface flex items-center justify-center sm:justify-start gap-3">
            <div className="w-10 h-10 bg-primary-container rounded-2xl flex items-center justify-center p-1.5 transform -rotate-6">
              <img 
                src="https://cdn-icons-png.flaticon.com/512/2262/2262729.png" 
                alt="Expressive Transfer Icon" 
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            Expressive Transfer
          </h1>
          <p className="text-gray-600 font-medium">Secure, temporary file sharing.</p>
        </div>

        <AnimatePresence mode="wait">
          {step === 'drop' && (
            <motion.div key="drop_container">
              {/* @ts-expect-error M3E web component */}
              <m3e-button-group variant="connected" className="mb-6">
                {/* @ts-expect-error M3E web component */}
                <m3e-button
                  variant="tonal"
                  toggle
                  selected={transferMode === 'file'}
                  onClick={() => setTransferMode('file')}
                >
                  File
                  {/* @ts-expect-error M3E web component */}
                </m3e-button>
                {/* @ts-expect-error M3E web component */}
                <m3e-button
                  variant="tonal"
                  toggle
                  selected={transferMode === 'text'}
                  onClick={() => setTransferMode('text')}
                >
                  Text
                  {/* @ts-expect-error M3E web component */}
                </m3e-button>
                {/* @ts-expect-error M3E web component */}
              </m3e-button-group>

              {transferMode === 'file' ? (
                <motion.div
                  key="drop"
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className={`border-4 border-dashed rounded-[40px] p-8 sm:p-12 transition-colors duration-300 flex flex-col items-center justify-center min-h-[300px]
                    ${isDragActive ? 'border-primary bg-primary-container/20' : 'border-gray-200 hover:border-primary/50 hover:bg-surface-container bg-white'}
                  `}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <input type="file" ref={fileInputRef} className="hidden" multiple onChange={handleFileChange} />
                  <input type="file" ref={cameraInputRef} className="hidden" capture="environment" accept="image/*,video/*" onChange={handleFileChange} />
                  <motion.div 
                    animate={{ y: isDragActive ? -10 : 0 }}
                    transition={{ type: "spring", stiffness: 300 }}
                    className={`w-20 h-20 rounded-[32px] flex items-center justify-center mb-6 transition-colors duration-300
                      ${isDragActive ? 'bg-primary text-white' : 'bg-secondary-container text-on-secondary-container'}
                    `}
                  >
                    <UploadCloud size={40} strokeWidth={1.5} />
                  </motion.div>
                  <h3 className="text-xl font-bold mb-6 text-center">Drag & Drop</h3>
                  <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
                    <button onClick={() => fileInputRef.current?.click()} className="flex-1 py-3 bg-white border border-gray-200 rounded-full font-bold text-sm text-gray-700 hover:bg-gray-50 shadow-sm transition-colors text-center">
                      Browse Files
                    </button>
                    <button onClick={() => cameraInputRef.current?.click()} className="flex-1 py-3 bg-white border border-gray-200 rounded-full font-bold text-sm text-gray-700 hover:bg-gray-50 shadow-sm flex items-center justify-center gap-2 transition-colors">
                      <Camera size={16} /> Take Picture
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="text"
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="bg-white rounded-[40px] p-6 shadow-xl shadow-primary/5 border border-gray-100 flex flex-col min-h-[300px]"
                >
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-gray-700">Type or Paste</h3>
                    <div className="flex bg-gray-100 rounded-full p-0.5">
                      <button 
                        onClick={() => setTextMode('markdown')}
                        className={`px-3 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider transition-colors ${textMode === 'markdown' ? 'bg-white text-primary-dark shadow-sm' : 'text-gray-400'}`}
                      >
                        Markdown
                      </button>
                      <button 
                        onClick={() => setTextMode('raw')}
                        className={`px-3 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider transition-colors ${textMode === 'raw' ? 'bg-white text-primary-dark shadow-sm' : 'text-gray-400'}`}
                      >
                        Raw
                      </button>
                    </div>
                  </div>
                  <textarea 
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder={textMode === 'markdown' ? "Type markdown here...\n\n# Heading 1\n- Bullet point 1\n- Bullet point 2" : "Paste raw text here..."}
                    className="flex-1 w-full p-4 bg-surface-container rounded-2xl resize-none outline-none text-sm font-medium text-gray-700 min-h-[200px] mb-4"
                  />
                  <button 
                    onClick={handleTextSubmit}
                    disabled={!textContent.trim()}
                    className="w-full py-4 bg-primary hover:bg-primary-dark disabled:opacity-50 disabled:hover:bg-primary text-white rounded-full font-bold text-lg transition-all shadow-lg shadow-primary/30 flex justify-center items-center gap-2 group"
                  >
                    Transfer Text
                    <MoveRight size={20} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                </motion.div>
              )}
              
              <HistorySection ids={historyIds} onDelete={removeFromHistory} onReShare={handleReShare} />
            </motion.div>
          )}

          {step === 'config' && files.length > 0 && (
            <motion.div
              key="config"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -40, opacity: 0 }}
              transition={{ type: "spring", bounce: 0.4 }}
              className="bg-white rounded-[40px] p-8 shadow-xl shadow-primary/5 border border-gray-100"
            >
              <div className="max-h-[300px] overflow-y-auto pr-2 mb-6 custom-scrollbar">
                {files.map((file, idx) => (
                  <div key={idx} className="flex items-center gap-4 mb-4 bg-surface-container p-4 rounded-[24px]">
                    <div className="w-12 h-12 bg-secondary-container text-secondary-dark rounded-[20px] flex items-center justify-center shrink-0">
                      {getFileIcon(file.type)}
                    </div>
                    <div className="overflow-hidden">
                      <h3 className="font-bold text-sm break-all" title={file.name}>{file.name}</h3>
                      <p className="text-xs text-gray-500">
                        {file.size > 1024 * 1024 
                          ? `${(file.size / 1024 / 1024).toFixed(2)} MB` 
                          : `${(file.size / 1024).toFixed(1)} KB`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {files.length > 1 && (
                <div className="mb-6 p-4 bg-primary-container/20 border border-primary-container rounded-3xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Layers size={24} className="text-primary-dark" />
                    <div>
                      <h4 className="font-bold text-primary-dark text-sm">Batch Share</h4>
                      <p className="text-xs text-on-surface-variant">Multiple files in one link</p>
                    </div>
                  </div>
                  <div className="bg-white px-3 py-1 rounded-full font-bold text-xs text-primary-dark">
                    {files.length} Files
                  </div>
                </div>
              )}

              <div className="mb-8 p-4 bg-primary-container/10 border border-primary-container/30 rounded-3xl flex items-start gap-3">
                <ShieldCheck size={24} className="text-primary-dark shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-primary-dark mb-1">Auto-expiring securely</h4>
                  <p className="text-sm text-gray-600">These files and their share link will automatically expire in 24 hours.</p>
                </div>
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={reset}
                  className="px-6 py-4 rounded-full font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleUpload}
                  className="flex-1 py-4 bg-primary hover:bg-primary-dark text-white rounded-full font-bold text-lg transition-all shadow-lg shadow-primary/30 flex justify-center items-center gap-2 group"
                >
                  Generate {files.length > 1 ? 'Batch' : 'Link'}
                  <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 'uploading' && (
            <motion.div
              key="uploading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white rounded-[40px] p-8 sm:p-12 shadow-xl border border-gray-100 flex flex-col items-center justify-center text-center min-h-[360px]"
            >
              <div className="relative w-24 h-24 mb-6">
                <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  className="absolute inset-0 border-4 border-surface-container border-t-primary rounded-full"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <UploadCloud size={32} className="text-primary" />
                </div>
              </div>
              <h3 className="text-2xl font-bold mb-2">
                {totalProgress < 100 ? 'Uploading...' : 'Finalizing...'}
              </h3>
              <p className="text-gray-500 font-medium mb-8">
                {totalProgress < 100 
                  ? `Transferring ${files.length} ${files.length === 1 ? 'file' : 'files'} securely.`
                  : 'Wrapping up your transfer...'}
              </p>
              
              <div className="w-full bg-surface-container h-4 rounded-full overflow-hidden mb-2">
                <motion.div 
                  className="h-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: `${totalProgress}%` }}
                />
              </div>
              <div className="w-full flex justify-between px-1">
                <span className="text-[10px] font-bold text-primary-dark uppercase tracking-widest">{Math.round(totalProgress)}% Complete</span>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Encrypted</span>
              </div>
            </motion.div>
          )}

          {step === 'share' && shareId && (
            <ShareSuccess shareId={shareId} onReset={reset} expireHours={expireHours} />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const getFileIcon = (type?: string, isBatch?: boolean, size: number = 24) => {
  if (isBatch) return <Layers size={size} />;
  if (!type) return <FileIcon size={size} />;
  if (type.startsWith('image/')) return <ImageIcon size={size} />;
  if (type.startsWith('audio/')) return <AudioLines size={size} />;
  if (type.startsWith('video/')) return <Video size={size} />;
  if (type.startsWith('text/') || type.includes('pdf') || type.includes('document')) return <FileText size={size} />;
  if (type.includes('zip') || type.includes('archive') || type.includes('compressed')) return <Archive size={size} />;
  return <FileIcon size={size} />;
};

function HistorySection({ ids, onDelete, onReShare }: { ids: string[], onDelete: (id: string) => void, onReShare: (id: string) => void }) {
  const files = useQuery(api.files.getHistoryItems, { ids });
  const deleteFile = useMutation(api.files.deleteHistoryItem);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const handleDelete = async (historyId: string) => {
    await deleteFile({ historyId });
    onDelete(historyId);
    setConfirmingDelete(null);
  };

  if (ids.length === 0) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 px-2">
        <div className="flex items-center gap-2">
          <History size={18} className="text-primary" />
          <h3 className="font-bold text-gray-700">Recent Files</h3>
        </div>
        <span className="text-[10px] bg-gray-100 text-gray-400 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider self-start sm:self-auto">
          Local History Only
        </span>
      </div>
      
      <div className="space-y-3">
        {files === undefined ? (
          <div className="h-20 bg-gray-50 rounded-3xl animate-pulse" />
        ) : files.length === 0 ? (
          <p className="text-sm text-gray-400 px-2 italic">History cleared or expired.</p>
        ) : (
          <>
            {files.map(file => (
              <motion.div 
                key={file.historyId}
                layout
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-white p-4 rounded-[24px] border border-gray-100 flex flex-col sm:flex-row items-start sm:items-center gap-4 hover:shadow-md transition-shadow group overflow-hidden relative"
              >
                <AnimatePresence>
                  {confirmingDelete === file.historyId && (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 bg-red-50 z-20 flex flex-col sm:flex-row items-center justify-center sm:justify-between px-6 gap-3"
                    >
                      <p className="text-sm font-bold text-red-600">Delete permanently?</p>
                      <div className="flex gap-3">
                        <button 
                          onClick={() => setConfirmingDelete(null)}
                          className="px-5 py-2.5 rounded-full text-sm font-bold text-gray-500 bg-white shadow-sm transition-colors"
                        >
                          Cancel
                        </button>
                        <button 
                          onClick={() => handleDelete(file.historyId)}
                          className="px-6 py-2.5 bg-red-500 text-white rounded-full text-sm font-bold shadow-md hover:bg-red-600 transition-colors"
                        >
                          Confirm
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex items-center gap-4 w-full sm:w-auto">
                  <div className="w-12 h-12 bg-secondary-container text-secondary-dark rounded-xl flex items-center justify-center shrink-0">
                    {getFileIcon(file.type, file.itemType === 'batch')}
                  </div>
                  
                  <div className="flex-1 overflow-hidden sm:hidden">
                    <h4 className="font-bold text-sm truncate" title={file.name}>{file.name}</h4>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-[10px] text-gray-400 uppercase font-bold shrink-0">
                        {file.itemType === 'batch' 
                          ? 'Batch' 
                          : file.size > 1024 * 1024 
                            ? `${(file.size / 1024 / 1024).toFixed(1)}MB` 
                            : `${(file.size / 1024).toFixed(0)}KB`}
                      </p>
                      <Countdown expiresAt={file.expiresAt} expired={file.expired} />
                    </div>
                  </div>
                </div>
                
                <div className="hidden sm:block flex-1 overflow-hidden">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm truncate pr-2" title={file.name}>{file.name}</h4>
                    <p className="text-[10px] text-gray-400 uppercase font-bold shrink-0">
                      {file.itemType === 'batch' 
                        ? 'Batch' 
                        : file.size > 1024 * 1024 
                          ? `${(file.size / 1024 / 1024).toFixed(1)}MB` 
                          : `${(file.size / 1024).toFixed(0)}KB`}
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-4 mt-1">
                    <Countdown expiresAt={file.expiresAt} expired={file.expired} />
                  </div>
                </div>
                
                <div className="flex gap-3 w-full sm:w-auto justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-gray-50">
                  {!file.expired && (
                    <button 
                      onClick={() => onReShare(file.historyId)}
                      title="View QR Code & Copy Link"
                      className="w-11 h-11 rounded-full flex items-center justify-center text-gray-500 bg-gray-50 hover:bg-secondary-container hover:text-secondary-dark transition-colors"
                    >
                      <Share2 size={20} />
                    </button>
                  )}
                  <button 
                    onClick={() => window.open(`/?${file.itemType === 'batch' ? 'b' : 'f'}=${file.id}`, '_blank')}
                    title="Open Share Page"
                    className="w-11 h-11 rounded-full flex items-center justify-center text-gray-500 bg-gray-50 hover:bg-primary-container hover:text-primary transition-colors"
                  >
                    <ExternalLink size={20} />
                  </button>
                  <button 
                    onClick={() => setConfirmingDelete(file.historyId)}
                    title="Delete Permanently"
                    className="w-11 h-11 rounded-full flex items-center justify-center text-gray-500 bg-gray-50 hover:bg-red-50 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
              </motion.div>
            ))}
            <div className="pt-6 flex justify-center">
              <button 
                onClick={() => setConfirmingClear(true)}
                className="px-6 py-3 text-xs font-bold text-gray-400 hover:text-red-500 transition-colors uppercase tracking-widest border border-gray-100 rounded-full bg-white/50"
              >
                Clear History
              </button>
            </div>

            <AnimatePresence>
              {confirmingClear && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setConfirmingClear(false)}
                    className="absolute inset-0 bg-on-surface/40 backdrop-blur-sm"
                  />
                  <motion.div 
                    initial={{ scale: 0.9, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.9, opacity: 0, y: 20 }}
                    className="relative w-full max-w-sm bg-white rounded-[40px] p-8 shadow-2xl border border-gray-100 flex flex-col items-center text-center"
                  >
                    <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-6">
                      <Trash2 size={32} />
                    </div>
                    <h3 className="text-xl font-bold mb-2">Clear all history?</h3>
                    <p className="text-gray-500 mb-8 text-sm">This will hide your past uploads from this device. The files will still exist until they expire.</p>
                    
                    <div className="flex flex-col w-full gap-3">
                      <button 
                        onClick={() => {
                          localStorage.removeItem('transfer_history');
                          window.location.reload();
                        }}
                        className="w-full py-4 bg-red-500 hover:bg-red-600 text-white rounded-full font-bold transition-all shadow-lg shadow-red-500/30"
                      >
                        Yes, clear history
                      </button>
                      <button 
                        onClick={() => setConfirmingClear(false)}
                        className="w-full py-4 text-gray-500 font-bold hover:bg-gray-50 rounded-full transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </motion.div>
  );
}

function Countdown({ expiresAt, expired }: { expiresAt: number, expired: boolean }) {
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    if (expired) {
      setTimeLeft("Expired");
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const diff = expiresAt - now;

      if (diff <= 0) {
        setTimeLeft("Expired");
        clearInterval(interval);
      } else {
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        
        if (hours > 0) {
          setTimeLeft(`${hours}h ${minutes}m left`);
        } else if (minutes > 0) {
          setTimeLeft(`${minutes}m ${seconds}s left`);
        } else {
          setTimeLeft(`${seconds}s left`);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [expiresAt, expired]);

  return (
    <div className={`flex items-center gap-1.5 text-[10px] font-bold ${expired ? 'text-red-400' : 'text-secondary-dark'}`}>
      <Clock size={12} />
      {timeLeft}
    </div>
  );
}

function ShareSuccess({ shareId, onReset, expireHours }: { shareId: string; onReset: () => void; expireHours: number }) {
  const [type, id] = shareId.split(':');
  const shareUrl = `${window.location.origin}/?${type}=${id}`;
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="bg-white rounded-[40px] p-8 shadow-xl shadow-secondary/10 border border-secondary-container"
    >
      <div className="w-16 h-16 bg-secondary text-white rounded-full mx-auto flex items-center justify-center mb-6 shadow-lg shadow-secondary/40">
        <CheckCircle2 size={36} />
      </div>
      <h2 className="text-3xl font-extrabold text-center mb-2">Ready to share</h2>
      <p className="text-center text-gray-500 font-medium mb-8">
        {type === 'b' ? 'Batch link' : 'File link'} expires in {expireHours} hours.
      </p>

      <div className="bg-surface-container p-4 sm:p-6 rounded-[32px] flex flex-col items-center gap-6 mb-8 w-full overflow-hidden">
        <div className="bg-white p-4 rounded-2xl shadow-sm shrink-0">
          <QRCodeSVG value={shareUrl} size={160} fgColor="#1E1E1E" className="max-w-full h-auto" />
        </div>
        
        <div className="w-full flex items-center gap-2 bg-white p-1 rounded-full border border-gray-200 overflow-hidden">
          <input 
            type="text" 
            readOnly 
            value={shareUrl}
            className="flex-1 bg-transparent pl-4 pr-2 text-xs sm:text-sm outline-none text-gray-600 font-medium truncate min-w-0"
          />
          <button 
            onClick={handleCopy}
            className={`w-11 h-11 sm:w-12 sm:h-12 shrink-0 flex items-center justify-center rounded-full transition-colors ${
              copied ? 'bg-secondary text-white' : 'bg-primary-container text-primary-dark hover:bg-primary hover:text-white'
            }`}
          >
            {copied ? <CheckCircle2 size={20} /> : <Copy size={20} />}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 w-full">
        <button 
          onClick={() => window.open(shareUrl, '_blank')}
          className="w-full py-4 bg-primary hover:bg-primary-dark text-white rounded-full font-bold transition-all shadow-lg shadow-primary/30 flex items-center justify-center gap-2"
        >
          <ExternalLink size={20} />
          Open Link
        </button>
        <button 
          onClick={onReset}
          className="w-full py-4 text-gray-500 font-bold hover:bg-gray-100 rounded-full transition-colors"
        >
          Send another {type === 'b' ? 'batch' : 'file'}
        </button>
      </div>
    </motion.div>
  );
}

function ViewShareScreen({ fileId }: { fileId: string }) {
  const fileDetails = useQuery(api.files.getFileDetails, { id: fileId });
  const [textContent, setTextContent] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const shareUrl = `${window.location.origin}/?f=${fileId}`;

  const isPreviewable = fileDetails && (
    fileDetails.type?.startsWith('image/') || 
    fileDetails.type?.startsWith('audio/') || 
    fileDetails.type?.startsWith('video/') || 
    fileDetails.type === 'application/pdf' || 
    fileDetails.type?.startsWith('text/') || 
    fileDetails.type === 'application/json' ||
    fileDetails.type === 'application/javascript'
  );

  useEffect(() => {
    const isText = fileDetails?.type?.startsWith('text/') || 
                   fileDetails?.type === 'application/json' ||
                   fileDetails?.type === 'application/javascript';

    if (fileDetails?.url && (fileDetails.isTextSnippet || (showPreview && isText))) {
      fetch(fileDetails.url).then(res => res.text()).then(setTextContent);
    }
  }, [fileDetails, showPreview]);

  const goHome = () => {
    window.location.href = '/';
  };

  const handleCopyText = () => {
    if (textContent) {
      navigator.clipboard.writeText(textContent);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="w-full min-h-screen flex items-center justify-center p-6 relative overflow-hidden bg-surface">
      <div className="absolute top-[-20%] right-[-10%] w-[60vw] h-[60vw] rounded-full bg-secondary-container/40 blur-3xl z-0" />
      
      <div className="w-full max-w-md relative z-10">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="bg-white rounded-[40px] p-8 shadow-xl border border-gray-100"
        >
          {fileDetails === undefined ? (
            <div className="flex flex-col items-center justify-center py-12">
               <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  className="w-12 h-12 border-4 border-surface-container border-t-secondary rounded-full mb-4"
                />
                <p className="font-bold text-gray-500">Locating file...</p>
            </div>
          ) : fileDetails === null ? (
            <div className="text-center py-8">
              <div className="w-20 h-20 bg-red-100 text-red-500 rounded-full mx-auto flex items-center justify-center mb-6">
                <XCircle size={40} />
              </div>
              <h2 className="text-2xl font-bold mb-2">Not found</h2>
              <p className="text-gray-500 mb-8">The file may have expired and been deleted.</p>
              <button 
                onClick={goHome}
                className="w-full py-4 bg-surface-container font-bold rounded-full hover:bg-gray-200 transition-colors"
              >
                Go back
              </button>
            </div>
          ) : fileDetails.expired ? (
            <div className="text-center py-8">
              <div className="w-20 h-20 bg-orange-100 text-orange-500 rounded-full mx-auto flex items-center justify-center mb-6">
                <XCircle size={40} />
              </div>
              <h2 className="text-2xl font-bold mb-2">Link Expired</h2>
              <p className="text-gray-500 mb-8">This temporary file has automatically expired.</p>
              <button 
                onClick={goHome}
                className="w-full py-4 bg-surface-container font-bold rounded-full hover:bg-gray-200 transition-colors"
              >
                Send a new file
              </button>
            </div>
          ) : fileDetails.isTextSnippet ? (
            <div className="text-left">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Text Snippet</h2>
                <button onClick={handleCopyText} className="flex items-center gap-1 text-sm bg-surface-container py-1.5 px-3 rounded-full text-primary-dark hover:bg-primary-container transition-colors font-bold">
                  {copiedText ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                  {copiedText ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="bg-surface-container p-4 rounded-3xl max-h-[40vh] overflow-y-auto mb-6 custom-scrollbar focus-visible:outline-none">
                {textContent === null ? (
                   <div className="h-20 bg-gray-50 rounded animate-pulse" />
                ) : (fileDetails as any).textMode === 'markdown' ? (
                  <div className="markdown-body text-sm text-gray-800">
                    <ReactMarkdown>{textContent}</ReactMarkdown>
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap text-sm text-gray-700 font-mono">{textContent}</pre>
                )}
              </div>
              <button 
                onClick={goHome}
                className="w-full py-4 text-gray-500 font-bold hover:bg-surface-container rounded-full transition-colors"
              >
                Share your own file
              </button>
            </div>
          ) : (
            <div className="text-center">
              <div className="flex justify-end gap-2 mb-4">
                  <button onClick={() => setShowQR(!showQR)} className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-gray-500 hover:bg-primary-container hover:text-primary transition-colors">
                    <Share2 size={18} />
                  </button>
                  <button onClick={handleCopyLink} className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-gray-500 hover:bg-primary-container hover:text-primary transition-colors">
                    {copiedLink ? <CheckCircle2 size={18} className="text-secondary" /> : <Copy size={18} />}
                  </button>
              </div>

              <AnimatePresence>
                {showQR && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mb-6 bg-surface-container p-6 rounded-3xl flex justify-center overflow-hidden"
                  >
                    <div className="bg-white p-4 rounded-2xl shadow-sm">
                      <QRCodeSVG value={shareUrl} size={150} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="w-24 h-24 bg-secondary-container text-secondary-dark rounded-[32px] mx-auto flex items-center justify-center mb-6 transform rotate-3 shadow-md">
                {getFileIcon(fileDetails.type, false, 48)}
              </div>
              <h2 className="text-2xl font-bold mb-2 break-all" title={fileDetails.name}>{fileDetails.name}</h2>
              <p className="text-gray-500 font-medium mb-8">
                {fileDetails.size > 1024 * 1024 
                  ? `${(fileDetails.size / 1024 / 1024).toFixed(2)} MB` 
                  : `${(fileDetails.size / 1024).toFixed(1)} KB`}
              </p>

              <AnimatePresence>
                {showPreview && isPreviewable && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mb-6 overflow-hidden"
                  >
                    <div className="bg-surface-container p-2 rounded-[24px] border border-gray-100 mb-2">
                       {fileDetails.type?.startsWith('image/') ? (
                         <img src={fileDetails.url} alt={fileDetails.name} className="w-full h-auto rounded-2xl max-h-[400px] object-contain bg-white" referrerPolicy="no-referrer" />
                       ) : fileDetails.type?.startsWith('audio/') ? (
                         <div className="p-6 bg-white rounded-2xl flex flex-col items-center">
                            <div className="w-16 h-16 bg-secondary-container text-secondary-dark rounded-full flex items-center justify-center mb-4">
                               <AudioLines size={32} />
                            </div>
                            <audio 
                              controls 
                              src={fileDetails.url} 
                              className="w-full h-10 accent-primary"
                            />
                         </div>
                       ) : fileDetails.type?.startsWith('video/') ? (
                         <div className="overflow-hidden rounded-2xl bg-black aspect-video flex items-center justify-center">
                            <video 
                              controls 
                              src={fileDetails.url} 
                              className="w-full h-full"
                            />
                         </div>
                       ) : fileDetails.type === 'application/pdf' ? (
                         <iframe src={`${fileDetails.url}#toolbar=0`} className="w-full h-[400px] rounded-2xl border-none" title="PDF Preview" />
                       ) : (fileDetails.type?.startsWith('text/') || fileDetails.type === 'application/json' || fileDetails.type === 'application/javascript') ? (
                         <div className="bg-white p-4 rounded-2xl text-left max-h-[300px] overflow-y-auto font-mono text-xs text-gray-700 custom-scrollbar focus-visible:outline-none">
                            {textContent === null ? (
                               <div className="h-20 flex items-center justify-center italic text-gray-400">Loading preview...</div>
                            ) : (
                              <pre className="whitespace-pre-wrap">{textContent}</pre>
                            )}
                         </div>
                       ) : null}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {isPreviewable && !fileDetails.isTextSnippet && (
                <button 
                  onClick={() => setShowPreview(!showPreview)}
                  className="w-full flex items-center justify-center gap-2 py-3 mb-3 border-2 border-primary-container text-primary-dark rounded-full font-bold hover:bg-primary-container/30 transition-colors shadow-sm"
                >
                  {showPreview ? <EyeOff size={20} /> : <Eye size={20} />}
                  {showPreview ? 'Hide Preview' : 'Preview'}
                </button>
              )}

              <a 
                href={fileDetails.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full block py-4 bg-secondary hover:bg-secondary-dark text-white rounded-full font-bold text-lg transition-all shadow-lg shadow-secondary/30 mb-4"
              >
                <div className="flex items-center justify-center gap-2">
                  <Download size={24} />
                  Download
                </div>
              </a>

              <button 
                onClick={goHome}
                className="w-full py-4 text-gray-500 font-bold hover:bg-surface-container rounded-full transition-colors"
              >
                Share your own file
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

function ViewBatchScreen({ batchId }: { batchId: string }) {
  const batchDetails = useQuery(api.files.getBatchDetails, { id: batchId });
  const [downloadingAll, setDownloadingAll] = useState(false);
  const shareUrl = `${window.location.origin}/?b=${batchId}`;
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);

  const previewFile = (batchDetails as any)?.files?.find((f: any) => f.id === previewFileId);

  useEffect(() => {
    if (previewFile && (previewFile.type?.startsWith('text/') || previewFile.type === 'application/json' || previewFile.type === 'application/javascript')) {
      setTextContent(null);
      fetch(previewFile.url).then(res => res.text()).then(setTextContent);
    }
  }, [previewFileId, previewFile?.url]);

  const goHome = () => {
    window.location.href = '/';
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const updateBatch = useMutation(api.files.updateBatch);
  const deleteBatchMutation = useMutation(api.files.deleteBatch);
  const removeFromBatchList = useMutation(api.files.removeFromBatch);
  const deleteFileMutation = useMutation(api.files.deleteFile);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || !batchDetails || (batchDetails as any).expired) return;
    setManaging(true);
    try {
      const newFiles = Array.from(e.target.files);
      const currentFileIds = batchDetails.files.map((f: any) => f.id);
      const newlyCreatedIds: any[] = [];

      for (const file of newFiles) {
        const postUrl = await generateUploadUrl();
        const result = await fetch(postUrl, {
          method: "POST",
          headers: { "Content-Type": file.type },
          body: file,
        });
        const { storageId } = await result.json();
        
        const fileId = await saveFile({
          storageId,
          name: file.name,
          size: file.size,
          type: file.type,
          expiresAt: batchDetails.expiresAt,
        });
        newlyCreatedIds.push(fileId);
      }

      await updateBatch({
        id: batchId as any,
        fileIds: [...currentFileIds, ...newlyCreatedIds] as any,
      });
    } catch (e) {
      console.error(e);
      alert("Error adding files");
    } finally {
      setManaging(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = async (fileIdToRemove: string) => {
    if (!batchDetails) return;
    if (batchDetails.files.length <= 1) {
      if (confirm("Removing the last file will delete the entire batch. Proceed?")) {
        await handleDeleteBatch();
      }
      return;
    }

    setManaging(true);
    try {
      await removeFromBatchList({
        batchId: (batchDetails as any).id,
        fileId: fileIdToRemove as any,
      });
      await deleteFileMutation({ id: fileIdToRemove as any });
      if (previewFileId === fileIdToRemove) setPreviewFileId(null);
    } catch (e) {
      console.error(e);
      alert("Error removing file");
    } finally {
      setManaging(false);
    }
  };

  const handleDeleteBatch = async () => {
    if (!confirm("Are you sure you want to delete this entire batch? This cannot be undone.")) return;
    setManaging(true);
    try {
      await deleteBatchMutation({ id: batchId as any });
      goHome();
    } catch (e) {
      console.error(e);
      alert("Error deleting batch");
      setManaging(false);
    }
  };
  const handleDownloadAll = async () => {
    if (!batchDetails || !batchDetails.files) return;
    setDownloadingAll(true);
    try {
      const zip = new JSZip();
      for (const file of batchDetails.files) {
        const response = await fetch(file.url);
        const blob = await response.blob();
        zip.file(file.name, blob);
      }
      const content = await zip.generateAsync({ type: "blob" });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `${batchDetails.name || 'batch'}.zip`;
      link.click();
    } catch (e) {
      console.error(e);
      alert("Error generating zip");
    } finally {
      setDownloadingAll(false);
    }
  };

  return (
    <div className="w-full min-h-screen flex items-center justify-center p-6 relative overflow-hidden bg-surface">
      <div className="absolute top-[-20%] left-[-10%] w-[60vw] h-[60vw] rounded-full bg-primary-container/30 blur-3xl z-0" />
      
      <div className="w-full max-w-lg relative z-10">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="bg-white rounded-[40px] p-8 shadow-xl border border-gray-100"
        >
          {batchDetails === undefined ? (
            <div className="flex flex-col items-center justify-center py-12">
               <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  className="w-12 h-12 border-4 border-surface-container border-t-primary rounded-full mb-4"
                />
                <p className="font-bold text-gray-500">Retrieving batch...</p>
            </div>
          ) : batchDetails === null || (batchDetails as any).expired ? (
            <div className="text-center py-8">
              <div className="w-20 h-20 bg-orange-100 text-orange-500 rounded-full mx-auto flex items-center justify-center mb-6">
                <XCircle size={40} />
              </div>
              <h2 className="text-2xl font-bold mb-2">Batch Expired</h2>
              <p className="text-gray-500 mb-8">This temporary batch has automatically expired.</p>
              <button 
                onClick={goHome}
                className="w-full py-4 bg-surface-container font-bold rounded-full hover:bg-gray-200 transition-colors"
              >
                Go Home
              </button>
            </div>
          ) : (
            <div className="text-center">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-left break-all pr-4">{(batchDetails as any).name}</h2>
                <div className="flex gap-2">
                  <button onClick={() => setShowQR(!showQR)} className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-gray-500 hover:bg-primary-container hover:text-primary transition-colors">
                    <Share2 size={20} />
                  </button>
                  <button onClick={handleCopyLink} className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-gray-500 hover:bg-primary-container hover:text-primary transition-colors">
                    {copiedLink ? <CheckCircle2 size={20} className="text-secondary" /> : <Copy size={20} />}
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {showQR && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mb-6 bg-surface-container p-6 rounded-3xl flex justify-center overflow-hidden"
                  >
                    <div className="bg-white p-4 rounded-2xl shadow-sm">
                      <QRCodeSVG value={shareUrl} size={150} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex items-center justify-between mb-4">
                <p className="text-[10px] uppercase font-bold text-gray-400">
                  {batchDetails.files.length} {batchDetails.files.length === 1 ? 'file' : 'files'}
                </p>
                <div className="flex gap-2">
                  <input 
                    type="file" 
                    multiple 
                    ref={fileInputRef} 
                    onChange={handleAddFiles} 
                    className="hidden" 
                  />
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={managing}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-container text-primary-dark rounded-full text-xs font-bold hover:bg-primary hover:text-white transition-all disabled:opacity-50"
                  >
                    {managing ? <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}><Layers size={14} /></motion.div> : <Plus size={14} />}
                    Add more
                  </button>
                  <button 
                    onClick={handleDeleteBatch}
                    disabled={managing}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-red-100 text-red-600 rounded-full text-xs font-bold hover:bg-red-600 hover:text-white transition-all disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                    Delete Batch
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {previewFileId && previewFile && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mb-6 relative group"
                  >
                    <div className="bg-surface-container p-4 rounded-[32px] border border-primary-container/30 overflow-hidden">
                      <div className="flex items-center justify-between mb-3 px-2">
                         <h4 className="font-bold text-sm text-primary-dark truncate pr-4">{previewFile.name}</h4>
                         <button 
                           onClick={() => setPreviewFileId(null)}
                           className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-gray-400 hover:text-red-500 shadow-sm"
                         >
                           <XCircle size={16} />
                         </button>
                      </div>
                      
                      <div className="rounded-2xl overflow-hidden bg-white shadow-inner min-h-[120px] flex items-center justify-center">
                         {previewFile.type?.startsWith('image/') ? (
                           <img src={previewFile.url} alt={previewFile.name} className="w-full h-auto max-h-[350px] object-contain" referrerPolicy="no-referrer" />
                         ) : previewFile.type?.startsWith('audio/') ? (
                           <div className="p-8 w-full flex flex-col items-center bg-gradient-to-br from-secondary-container/30 to-white">
                              <div className="w-20 h-20 bg-secondary-container text-secondary-dark rounded-[28px] flex items-center justify-center mb-6 shadow-sm transform -rotate-3 group-hover:rotate-0 transition-transform">
                                 <AudioLines size={40} />
                              </div>
                              <audio 
                                controls 
                                src={previewFile.url} 
                                className="w-full h-12 accent-secondary"
                              />
                              <p className="mt-4 text-[10px] font-bold text-secondary-dark uppercase tracking-widest">Audio Content</p>
                           </div>
                         ) : previewFile.type?.startsWith('video/') ? (
                           <div className="w-full h-full bg-black flex items-center justify-center">
                              <video 
                                controls 
                                src={previewFile.url} 
                                className="w-full max-h-[350px]"
                              />
                           </div>
                         ) : previewFile.type === 'application/pdf' ? (
                           <iframe src={`${previewFile.url}#toolbar=0`} className="w-full h-[350px] border-none" title="PDF Preview" />
                         ) : textContent !== null ? (
                           <div className="w-full p-6 text-left font-mono text-[11px] text-gray-700 max-h-[300px] overflow-y-auto custom-scrollbar bg-gray-50/50">
                              <pre className="whitespace-pre-wrap leading-relaxed">{textContent}</pre>
                           </div>
                         ) : (
                           <div className="p-12 text-center">
                             <div className="w-12 h-12 bg-gray-100 text-gray-400 rounded-full flex items-center justify-center mx-auto mb-3">
                               <FileIcon size={24} />
                             </div>
                             <p className="text-gray-400 italic text-sm">Preview not available for this file type</p>
                           </div>
                         )}
                      </div>
                      <div className="mt-3 flex justify-end px-2">
                        <a href={previewFile.url} download={previewFile.name} className="flex items-center gap-1.5 text-xs font-bold text-secondary-dark bg-secondary-container px-4 py-2 rounded-full hover:bg-secondary hover:text-white transition-all">
                          <Download size={14} /> Download File
                        </a>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-3 mb-8 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar focus-visible:outline-none">
                {(batchDetails as any).files.map((file: any) => (
                  <div key={file.id} className={`bg-surface-container p-4 rounded-[24px] border transition-all flex items-center gap-4 group relative ${previewFileId === file.id ? 'border-primary shadow-md ring-2 ring-primary/10' : 'border-gray-100'}`}>
                    <div className="w-12 h-12 bg-white text-secondary-dark rounded-xl flex items-center justify-center shrink-0 shadow-sm">
                      {getFileIcon(file.type)}
                    </div>
                    <div className="flex-1 text-left overflow-hidden">
                      <h4 className="font-bold text-sm break-all">{file.name}</h4>
                      <p className="text-[10px] text-gray-400 font-bold uppercase">
                        {file.size > 1024 * 1024 
                          ? `${(file.size / 1024 / 1024).toFixed(1)}MB` 
                          : `${(file.size / 1024).toFixed(0)}KB`}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button 
                        onClick={() => setPreviewFileId(previewFileId === file.id ? null : file.id)}
                        title="Preview file"
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all shadow-sm ${previewFileId === file.id ? 'bg-primary text-white' : 'bg-white text-primary hover:bg-primary-container'}`}
                      >
                        {previewFileId === file.id ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                      <a 
                        href={file.url} 
                        download={file.name}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Download file"
                        className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-secondary hover:bg-secondary hover:text-white transition-all shadow-sm"
                      >
                        <Download size={18} />
                      </a>
                      <button 
                        onClick={() => handleRemoveFile(file.id)}
                        disabled={managing}
                        className="w-9 h-9 rounded-full bg-red-50 text-red-500 hover:bg-red-500 hover:text-white flex items-center justify-center transition-all shadow-sm disabled:opacity-50"
                      >
                        <XCircle size={18} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-3">
                <button 
                  onClick={handleDownloadAll}
                  disabled={downloadingAll}
                  className="w-full py-4 bg-secondary hover:bg-secondary-dark text-white rounded-full font-bold text-lg transition-all shadow-lg shadow-secondary/30 flex items-center justify-center gap-2"
                >
                  {downloadingAll ? (
                   <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}><Layers size={24} /></motion.div>
                  ) : (
                    <Download size={24} />
                  )}
                  {downloadingAll ? 'Creating ZIP...' : 'Download All (.zip)'}
                </button>
                <button 
                  onClick={goHome}
                  className="w-full py-4 text-gray-500 font-bold hover:bg-surface-container rounded-full transition-colors"
                >
                  Share your own batch
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
