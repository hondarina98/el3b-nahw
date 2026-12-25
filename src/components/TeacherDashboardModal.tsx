/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  Lock,
  Plus,
  RefreshCw,
  Users,
  Copy,
  Check,
  Trash2,
  BarChart3,
  BookOpen,
  KeyRound,
  PlayCircle,
  Crown,
  Search,
} from 'lucide-react';
import { UserProfile, GrammarCategory } from '../game/types';
import { CATEGORY_META } from '../game/data';
import { apiRequest, ApiError } from '../api/client';
import { Modal, Alert, Spinner, EmptyState, Tabs } from './ui/Primitives';
import { soundManager } from '../utils/sound';
import { createOnlineRoom, cancelOnlineRoom } from '../services/multiplayer';

interface TeacherDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onOpenShop: () => void;
  onUserUpdated: (user: UserProfile) => void;
}

interface ClassRow {
  id: string;
  name: string;
  teacherName: string;
  joinCode: string;
  joinCodeExpiresAt: number;
  codeExpired: boolean;
  studentCount: number;
  wordCount: number;
  createdAt: number;
}

interface ReportStudent {
  displayName: string;
  avatar: string;
  level: number;
  xp: number;
  gamesPlayed: number;
  gamesWon: number;
  accuracyRate: number;
  nounsMatched: number;
  verbsMatched: number;
  particlesMatched: number;
  sentencesMatched: number;
}

interface ReportData {
  class: ClassRow;
  students: ReportStudent[];
  summary: {
    studentCount: number;
    gamesPlayed: number;
    gamesWon: number;
    averageAccuracy: number;
    categoryMatches: { noun: number; verb: number; particle: number; sentences: number };
  };
}

interface ClassWord {
  id: string;
  text: string;
  category: GrammarCategory;
  explanation?: string;
}

const fmtDate = (ms: number) => {
  try {
    return new Date(ms).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
};

interface StudentClassCardProps {
  userProfile: UserProfile;
  joinCode: string;
  onJoinCodeChange: (code: string) => void;
  studentBusy: boolean;
  studentError: string | null;
  studentToast: string | null;
  onJoinClass: (e: React.FormEvent) => void;
  onLeaveClass: () => void;
}

const StudentClassCard: React.FC<StudentClassCardProps> = ({
  userProfile,
  joinCode,
  onJoinCodeChange,
  studentBusy,
  studentError,
  studentToast,
  onJoinClass,
  onLeaveClass,
}) => (
  <div className="surface p-4 sm:p-5 space-y-3">
    <div className="flex items-center gap-2">
      <span className="w-9 h-9 rounded-xl bg-[#d9f5f3] text-[#0b8484] flex items-center justify-center"><KeyRound size={18} /></span>
      <div>
        <h3 className="font-extrabold text-[#2b1b4f] text-sm">هل أنت طالب؟ انضم إلى فصل معلمك</h3>
        <p className="text-[11px] font-bold text-[#6e6483]">أدخل رمز الفصل المكوّن من 6 أحرف. الرمز صالح 7 أيام.</p>
      </div>
    </div>
    {studentError && <Alert type="error">{studentError}</Alert>}
    {studentToast && <Alert type="success">{studentToast}</Alert>}
    {userProfile.classId ? (
      <div className="rounded-2xl border-2 border-[#a7e8e5] bg-[#ecfdfa] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-sm font-extrabold text-[#0b6b6b]">أنت عضو في فصل: {userProfile.className || 'فصل دراسي'}</div>
          <div className="text-[11px] font-bold text-[#3b6e6e]">كلمات المعلم المخصصة تُضاف تلقائياً إلى مبارياتك.</div>
        </div>
        <button type="button" className="btn btn-soft btn-sm shrink-0" disabled={studentBusy} onClick={onLeaveClass}>مغادرة الفصل</button>
      </div>
    ) : (
      <form onSubmit={onJoinClass} className="flex flex-col sm:flex-row gap-2">
        <input
          className="input flex-1 text-center font-black tracking-[0.25em] uppercase"
          value={joinCode}
          onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="ABC234"
          dir="ltr"
          aria-label="رمز الفصل"
        />
        <button type="submit" className="btn btn-teal shrink-0" disabled={studentBusy}>
          {studentBusy ? <Spinner className="w-5 h-5 !text-white" /> : 'انضمام'}
        </button>
      </form>
    )}
  </div>
);

export const TeacherDashboardModal: React.FC<TeacherDashboardModalProps> = ({ isOpen, onClose, userProfile, onOpenShop, onUserUpdated }) => {
  const isPremium = !!(userProfile.isPremium || userProfile.isAdmin);

  const [tab, setTab] = useState<'classes' | 'report' | 'words'>('classes');
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportData | null>(null);
  const [words, setWords] = useState<ClassWord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [newClassName, setNewClassName] = useState('');
  const [newWordText, setNewWordText] = useState('');
  const [newWordCategory, setNewWordCategory] = useState<GrammarCategory>('noun');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [challengeCode, setChallengeCode] = useState<string | null>(null);

  // Student join
  const [joinCode, setJoinCode] = useState('');
  const [studentBusy, setStudentBusy] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);
  const [studentToast, setStudentToast] = useState<string | null>(null);

  const selectedClass = classes.find((c) => c.id === selectedId) || null;
  const query = searchQuery.trim().toLowerCase();
  const filteredClasses = query ? classes.filter((c) => c.name.toLowerCase().includes(query)) : classes;
  const filteredWords = query
    ? words.filter((w) => {
        const meta = CATEGORY_META.find((m) => m.id === w.category);
        return w.text.toLowerCase().includes(query) || (meta?.label || '').includes(query);
      })
    : words;
  const filteredStudents = query && report ? report.students.filter((s) => s.displayName.toLowerCase().includes(query)) : report?.students || [];

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const loadClasses = async (keepSelected?: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; classes: ClassRow[] }>('/api/teacher/classes');
      setClasses(res.classes || []);
      const id = keepSelected ?? selectedId ?? res.classes?.[0]?.id ?? null;
      if (id) {
        setSelectedId(id);
        await loadReport(id);
        await loadWords(id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل الفصول.');
    } finally {
      setLoading(false);
    }
  };

  const loadReport = async (classId: string) => {
    try {
      const res = await apiRequest<{ success: boolean } & ReportData>(`/api/teacher/classes/${classId}/report`);
      setReport({ class: res.class, students: res.students || [], summary: res.summary });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل تقرير الفصل.');
    }
  };

  const loadWords = async (classId: string) => {
    try {
      const res = await apiRequest<{ success: boolean; words: ClassWord[] }>(`/api/teacher/classes/${classId}/words`);
      setWords(res.words || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل كلمات الفصل.');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setToast(null);
    setStudentError(null);
    setStudentToast(null);
    setChallengeCode(null);
    setNewClassName('');
    setTab('classes');
    if (isPremium) loadClasses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isPremium]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newClassName.trim().length < 2) {
      setError('اسم الفصل يجب أن يكون حرفين على الأقل.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; class: ClassRow }>('/api/teacher/classes', {
        method: 'POST',
        body: JSON.stringify({ name: newClassName.trim() }),
      });
      setNewClassName('');
      soundManager.playMatchSuccess();
      showToast(`تم إنشاء فصل «${res.class.name}» برمز انضمام صالح 7 أيام.`);
      await loadClasses(res.class.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر إنشاء الفصل.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async (classId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; class: ClassRow }>(`/api/teacher/classes/${classId}/regenerate-code`, { method: 'POST', body: '{}' });
      setClasses((prev) => prev.map((c) => (c.id === classId ? res.class : c)));
      if (report?.class.id === classId) setReport({ ...report, class: res.class });
      showToast('تم تجديد رمز الانضمام (صالح 7 أيام).');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تجديد الرمز.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(code);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setError('تعذر النسخ التلقائي؛ انسخ الرمز يدوياً.');
    }
  };

  const selectClass = async (id: string) => {
    setSelectedId(id);
    setError(null);
    setChallengeCode(null);
    await Promise.all([loadReport(id), loadWords(id)]);
  };

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    if (newWordText.trim().length < 2) {
      setError('نص الكلمة أو الجملة يجب أن يكون حرفين على الأقل.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; word: ClassWord; class: ClassRow }>(`/api/teacher/classes/${selectedId}/words`, {
        method: 'POST',
        body: JSON.stringify({ text: newWordText.trim(), category: newWordCategory }),
      });
      setWords((prev) => [...prev, res.word]);
      setClasses((prev) => prev.map((c) => (c.id === selectedId ? res.class : c)));
      setNewWordText('');
      soundManager.playMatchSuccess();
      showToast('أُضيفت الكلمة إلى بنك كلمات الفصل وستظهر في مباريات الطلاب.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر إضافة الكلمة.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWord = async (wordId: string) => {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; class: ClassRow }>(`/api/teacher/classes/${selectedId}/words/${wordId}`, { method: 'DELETE' });
      setWords((prev) => prev.filter((w) => w.id !== wordId));
      setClasses((prev) => prev.map((c) => (c.id === selectedId ? res.class : c)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر حذف الكلمة.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartClassChallenge = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await createOnlineRoom();
      if (res.success && res.roomCode) {
        setChallengeCode(res.roomCode);
        showToast('تم إنشاء غرفة تحدٍ للفصل. شارك الرمز مع طلابك (المؤهلون للمستوى 7).');
      } else {
        setError(res.error || 'تعذر إنشاء غرفة التحدي.');
      }
    } finally {
      setBusy(false);
    }
  };

  const cancelChallengeRoom = async () => {
    if (challengeCode) await cancelOnlineRoom(challengeCode);
    setChallengeCode(null);
  };

  // Student join/leave
  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setStudentError('أدخل رمز الفصل.');
      return;
    }
    setStudentBusy(true);
    setStudentError(null);
    setStudentToast(null);
    try {
      const res = await apiRequest<{ success: boolean; message: string; user: UserProfile }>('/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      onUserUpdated(res.user);
      soundManager.playMatchSuccess();
      setStudentToast(res.message);
      setJoinCode('');
    } catch (err) {
      setStudentError(err instanceof ApiError ? err.message : 'تعذر الانضمام إلى الفصل.');
    } finally {
      setStudentBusy(false);
    }
  };

  const handleLeaveClass = async () => {
    setStudentBusy(true);
    setStudentError(null);
    setStudentToast(null);
    try {
      const res = await apiRequest<{ success: boolean; user: UserProfile }>('/api/classes/leave', { method: 'POST', body: '{}' });
      onUserUpdated(res.user);
      setStudentToast('غادرت الفصل الدراسي.');
    } catch (err) {
      setStudentError(err instanceof ApiError ? err.message : 'تعذر مغادرة الفصل.');
    } finally {
      setStudentBusy(false);
    }
  };



  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (challengeCode) cancelOnlineRoom(challengeCode).catch(() => {});
        onClose();
      }}
      title="لوحة المعلم"
      subtitle={isPremium ? 'فصول حقيقية، تقارير مبنية على بيانات الطلاب الفعلية، وبنك كلمات مخصص.' : 'ميزة اشتراك المعلمين VIP + يمكن للطلاب الانضمام إلى فصول معلميهم.'}
      icon={<GraduationCap size={22} />}
      size="xl"
    >
      <div className="space-y-4">
        {!isPremium ? (
          <>
            <div className="rounded-3xl border-2 border-[#ddd6fe] bg-gradient-to-b from-[#f5f0ff] to-white p-5 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-white border-2 border-[#c4b5fd] flex items-center justify-center text-[#b45309]"><Lock size={28} /></div>
              <h3 className="font-display text-xl font-extrabold text-[#2b1b4f]">لوحة المعلم متاحة مع اشتراك VIP</h3>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed max-w-lg mx-auto">
                أنشئ فصولاً برمز انضمام محدود الصلاحية، تابع تقارير الإتقان الحقيقية لطلابك، وأضف كلمات وجملاً مخصصة تظهر داخل مبارياتهم.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-right max-w-2xl mx-auto text-[11px] font-bold text-[#4b3f68]">
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3">✓ فصول دراسية برمز انضمام وآخر صلاحية</div>
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3">✓ تقارير أداء من بيانات المباريات الفعلية</div>
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3">✓ بنك كلمات مخصص لكل فصل</div>
              </div>
              <button type="button" className="btn btn-gold" onClick={() => { onClose(); onOpenShop(); }}>
                <Crown size={17} /> الاشتراك من المتجر
              </button>
            </div>
            <StudentClassCard
              userProfile={userProfile}
              joinCode={joinCode}
              onJoinCodeChange={setJoinCode}
              studentBusy={studentBusy}
              studentError={studentError}
              studentToast={studentToast}
              onJoinClass={handleJoinClass}
              onLeaveClass={handleLeaveClass}
            />
          </>
        ) : (
          <>
            {error && <Alert type="error">{error}</Alert>}
            {toast && <Alert type="success">{toast}</Alert>}
            {challengeCode && (
              <Alert type="info">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                  <span>رمز غرفة تحدٍ للفصل: <strong className="text-xl tracking-[0.3em]" dir="ltr">{challengeCode}</strong> — صالح 5 دقائق (يتطلب المستوى 7 للانضمام).</span>
                  <div className="flex gap-1.5 shrink-0">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => handleCopy(challengeCode)}>{copiedId === challengeCode ? <Check size={14} /> : <Copy size={14} />} نسخ</button>
                    <button type="button" className="btn btn-soft btn-sm" onClick={cancelChallengeRoom}>إلغاء</button>
                  </div>
                </div>
              </Alert>
            )}

            <Tabs
              tabs={[
                { id: 'classes', label: 'فصولي', icon: <Users size={14} /> },
                { id: 'report', label: 'تقرير الطلاب', icon: <BarChart3 size={14} /> },
                { id: 'words', label: 'بنك الكلمات', icon: <BookOpen size={14} /> },
              ]}
              active={tab}
              onChange={(id) => {
                setTab(id as any);
                setSearchQuery('');
              }}
            />

            {/* Live search across the active teacher tab (preserves input focus while typing Arabic) */}
            <div className="relative">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" aria-hidden="true" />
              <input
                type="search"
                className="input pr-9"
                data-testid="teacher-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tab === 'words' ? 'ابحث في كلمات الفصل...' : tab === 'report' ? 'ابحث عن طالب بالاسم...' : 'ابحث في الفصول...'}
                aria-label="بحث في لوحة المعلم"
                autoComplete="off"
              />
            </div>

            {tab === 'classes' && (
              <div className="space-y-4">
                <form onSubmit={handleCreateClass} className="surface p-4 flex flex-col sm:flex-row gap-2">
                  <input
                    className="input flex-1"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="اسم الفصل (مثال: فرسان الضاد — الصف الخامس)"
                    maxLength={60}
                    aria-label="اسم الفصل الجديد"
                  />
                  <button type="submit" className="btn btn-primary shrink-0" disabled={busy}>
                    {busy ? <Spinner className="w-5 h-5 !text-white" /> : (<><Plus size={17} /> إنشاء فصل</>)}
                  </button>
                </form>

                {loading && classes.length === 0 ? (
                  <div className="py-8 flex justify-center"><Spinner className="w-7 h-7" /></div>
                ) : filteredClasses.length === 0 ? (
                  <EmptyState
                    icon={query ? '🔎' : '🏫'}
                    title={query ? 'لا توجد فصول تطابق بحثك' : 'لا توجد فصول بعد'}
                    description={query ? 'جرّب كلمة بحث أخرى أو امسح البحث.' : 'أنشئ أول فصل ثم شارك رمز الانضمام مع طلابك.'}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredClasses.map((c) => (
                      <div key={c.id} className={`rounded-3xl border-2 p-4 space-y-3 ${selectedId === c.id ? 'border-[#6d28d9] bg-[#faf7ff]' : 'border-[#eee5f8] bg-white'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-extrabold text-[#2b1b4f] truncate">{c.name}</h4>
                            <div className="text-[11px] font-bold text-[#857b98] mt-0.5">{c.studentCount} طالباً • {c.wordCount} كلمة مخصصة</div>
                          </div>
                          <button type="button" className="btn btn-soft btn-sm shrink-0" onClick={() => { selectClass(c.id); setTab('report'); }}>تقرير الطلاب</button>
                        </div>
                        <div className="rounded-2xl border-2 border-dashed border-[#c4b5fd] bg-white px-3 py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-bold text-[#857b98]">رمز الانضمام</div>
                            <div className={`font-display text-xl font-extrabold tracking-[0.25em] ${c.codeExpired ? 'text-[#b91c1c] line-through' : 'text-[#4c1d95]'}`} dir="ltr">{c.joinCode}</div>
                            <div className="text-[10px] font-bold text-[#857b98]">{c.codeExpired ? 'انتهت الصلاحية — جدّد الرمز' : `صالح حتى ${fmtDate(c.joinCodeExpiresAt)}`}</div>
                          </div>
                          <div className="flex flex-col gap-1.5 shrink-0">
                            <button type="button" className="btn btn-soft btn-sm" onClick={() => handleCopy(c.joinCode)}>{copiedId === c.joinCode ? <Check size={13} /> : <Copy size={13} />} نسخ</button>
                            <button type="button" className="btn btn-soft btn-sm" onClick={() => handleRegenerate(c.id)} disabled={busy}><RefreshCw size={13} /> تجديد</button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => { selectClass(c.id); setTab('words'); }}>كلمات الفصل</button>
                          <button type="button" className="btn btn-soft btn-sm flex-1" onClick={() => { selectClass(c.id); handleStartClassChallenge(); }} disabled={busy}>
                            <PlayCircle size={14} /> غرفة تحدٍ
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[10px] font-bold text-[#857b98] text-center leading-relaxed">
                  رمز الانضمام صالح 7 أيام ويمكن تجديده. غرفة التحدي تتبع قواعد الأونلاين: الانضمام يتطلب المستوى 7 (والخادم يتحقق).
                </p>
              </div>
            )}

            {tab === 'report' && (
              <div className="space-y-4">
                {classes.length > 1 && (
                  <div className="flex gap-2 flex-wrap">
                    {classes.map((c) => (
                      <button key={c.id} type="button" onClick={() => selectClass(c.id)} className={`rounded-full px-3 py-1.5 text-xs font-extrabold border-2 ${selectedId === c.id ? 'border-[#6d28d9] bg-[#f5f0ff] text-[#4c1d95]' : 'border-[#e9dff5] bg-white text-[#6e6483]'}`}>{c.name}</button>
                    ))}
                  </div>
                )}
                {!report ? (
                  <div className="py-8 flex justify-center"><Spinner className="w-7 h-7" /></div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3.5 text-center">
                        <div className="text-2xl font-black text-[#6d28d9]">{report.summary.studentCount}</div>
                        <div className="text-[11px] font-bold text-[#6e6483]">طالباً في الفصل</div>
                      </div>
                      <div className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3.5 text-center">
                        <div className="text-2xl font-black text-[#0b8484]">{report.summary.gamesPlayed}</div>
                        <div className="text-[11px] font-bold text-[#6e6483]">مباراة مكتملة</div>
                      </div>
                      <div className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3.5 text-center">
                        <div className="text-2xl font-black text-[#16a34a]">{report.summary.averageAccuracy}%</div>
                        <div className="text-[11px] font-bold text-[#6e6483]">متوسط الدقة</div>
                      </div>
                      <div className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3.5 text-center">
                        <div className="text-2xl font-black text-[#b45309]">{report.summary.gamesWon}</div>
                        <div className="text-[11px] font-bold text-[#6e6483]">فوز للطلاب</div>
                      </div>
                    </div>

                    <div className="surface p-4">
                      <h4 className="text-sm font-extrabold text-[#2b1b4f] mb-3">المطابقات الناجحة حسب النوع النحوي (كل الفصل)</h4>
                      <div className="space-y-2.5">
                        {[
                          ['الاسم', report.summary.categoryMatches.noun, '#E23D3D'],
                          ['الفعل', report.summary.categoryMatches.verb, '#F5A623'],
                          ['الحرف', report.summary.categoryMatches.particle, '#4F7DE0'],
                          ['الجملتان الاسمية والفعلية', report.summary.categoryMatches.sentences, '#6d28d9'],
                        ].map(([label, count, color]) => {
                          const max = Math.max(1, report.summary.categoryMatches.noun, report.summary.categoryMatches.verb, report.summary.categoryMatches.particle, report.summary.categoryMatches.sentences);
                          return (
                            <div key={String(label)}>
                              <div className="flex items-center justify-between text-xs font-extrabold text-[#4b3f68] mb-1">
                                <span>{label}</span><span>{count}</span>
                              </div>
                              <div className="progress-track">
                                <div className="h-full rounded-full" style={{ width: `${Math.round((Number(count) / max) * 100)}%`, background: String(color) }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {filteredStudents.length === 0 ? (
                      <EmptyState
                        icon={query && report.students.length > 0 ? '🔎' : '👥'}
                        title={query && report.students.length > 0 ? 'لا يوجد طلاب يطابقون بحثك' : 'لا يوجد طلاب في الفصل بعد'}
                        description={query && report.students.length > 0 ? 'جرّب اسماً آخر أو امسح البحث.' : 'شارك رمز الانضمام من تبويب «فصولي» مع طلابك.'}
                      />
                    ) : (
                      <div className="overflow-x-auto rounded-3xl border-2 border-[#eee5f8] bg-white">
                        <table className="w-full text-right text-xs">
                          <thead className="bg-[#faf7ff] text-[#6e6483]">
                            <tr>
                              <th className="px-3 py-2.5 font-extrabold">الطالب</th>
                              <th className="px-3 py-2.5 font-extrabold">المستوى</th>
                              <th className="px-3 py-2.5 font-extrabold">مباريات</th>
                              <th className="px-3 py-2.5 font-extrabold">فوز</th>
                              <th className="px-3 py-2.5 font-extrabold">الدقة</th>
                              <th className="px-3 py-2.5 font-extrabold">أسماء</th>
                              <th className="px-3 py-2.5 font-extrabold">أفعال</th>
                              <th className="px-3 py-2.5 font-extrabold">حروف</th>
                              <th className="px-3 py-2.5 font-extrabold">جمل</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredStudents.map((s, i) => (
                              <tr key={`${s.displayName}_${i}`} className="border-t border-[#f1eaf9] font-bold text-[#2b1b4f]">
                                <td className="px-3 py-2.5 whitespace-nowrap"><span className="ml-1">{s.avatar}</span>{s.displayName}</td>
                                <td className="px-3 py-2.5">{s.level}</td>
                                <td className="px-3 py-2.5">{s.gamesPlayed}</td>
                                <td className="px-3 py-2.5">{s.gamesWon}</td>
                                <td className="px-3 py-2.5">{s.accuracyRate}%</td>
                                <td className="px-3 py-2.5">{s.nounsMatched}</td>
                                <td className="px-3 py-2.5">{s.verbsMatched}</td>
                                <td className="px-3 py-2.5">{s.particlesMatched}</td>
                                <td className="px-3 py-2.5">{s.sentencesMatched}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <p className="text-[10px] font-bold text-[#857b98] text-center">تُبنى التقارير من إحصائيات المباريات المحفوظة على الخادم؛ لا تظهر أسماء المستخدمين أو بريدهم.</p>
                  </>
                )}
              </div>
            )}

            {tab === 'words' && (
              <div className="space-y-4">
                {classes.length === 0 ? (
                  <EmptyState icon="📝" title="أنشئ فصلاً أولاً" description="بعد إنشاء الفصل يمكنك إضافة كلمات وجمل مخصصة لطلابه." />
                ) : (
                  <>
                    {classes.length > 1 && (
                      <div className="flex gap-2 flex-wrap">
                        {classes.map((c) => (
                          <button key={c.id} type="button" onClick={() => selectClass(c.id)} className={`rounded-full px-3 py-1.5 text-xs font-extrabold border-2 ${selectedId === c.id ? 'border-[#6d28d9] bg-[#f5f0ff] text-[#4c1d95]' : 'border-[#e9dff5] bg-white text-[#6e6483]'}`}>{c.name}</button>
                        ))}
                      </div>
                    )}
                    <div className="text-xs font-bold text-[#6e6483]">
                      الفصل الحالي: <strong className="text-[#2b1b4f]">{selectedClass?.name || '—'}</strong> • الكلمات المخصصة تظهر تلقائياً ضمن بطاقات الكلمات في مباريات طلاب هذا الفصل.
                    </div>
                    <form onSubmit={handleAddWord} className="surface p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          className="input flex-1"
                          data-testid="teacher-word-input"
                          value={newWordText}
                          onChange={(e) => setNewWordText(e.target.value)}
                          placeholder="اكتب كلمة أو جملة (مثال: القِرَاءَةُ تُغَذِّي العَقْلَ)"
                          maxLength={100}
                          aria-label="الكلمة أو الجملة"
                        />
                        <select
                          className="input sm:w-[190px] shrink-0"
                          value={newWordCategory}
                          onChange={(e) => setNewWordCategory(e.target.value as GrammarCategory)}
                          aria-label="التصنيف النحوي"
                        >
                          {CATEGORY_META.map((m) => (
                            <option key={m.id} value={m.id}>{m.label} ({m.shapeLabel})</option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-primary shrink-0" disabled={busy}>إضافة</button>
                      </div>
                      <p className="text-[10px] font-bold text-[#857b98]">تأكد من صحة التصنيف النحوي؛ الطلاب سيطابقون الكلمة بالشكل الصحيح.</p>
                    </form>
                    {filteredWords.length === 0 ? (
                      <EmptyState
                        icon={query && words.length > 0 ? '🔎' : '📚'}
                        title={query && words.length > 0 ? 'لا توجد كلمات تطابق بحثك' : 'لا توجد كلمات مخصصة بعد'}
                        description={query && words.length > 0 ? 'جرّب كلمة أخرى أو امسح البحث.' : 'أضف أول كلمة من النموذج أعلاه.'}
                      />
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {filteredWords.map((w) => {
                          const meta = CATEGORY_META.find((m) => m.id === w.category);
                          return (
                            <div key={w.id} className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-[#2b1b4f]">{w.text}</div>
                                <div className="chip bg-[#f5f0ff] text-[#4c1d95] border border-[#e2d7f0] mt-1">{meta?.label || w.category}</div>
                              </div>
                              <button type="button" className="icon-btn !w-9 !h-9 text-[#b91c1c]" onClick={() => handleDeleteWord(w.id)} disabled={busy} aria-label={`حذف ${w.text}`}>
                                <Trash2 size={16} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};
