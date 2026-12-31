import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Gauge,
  Globe,
  GraduationCap,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  ACADEMIC_GROUPS,
  ACADEMIC_LEVELS,
  BD_EDUCATION_BOARDS,
  SUBJECT_CATALOG,
} from '../../data/curriculumCatalog';
import { formatFirebaseError } from '../../services/firebase';
import { compressAvatarToDataUrl } from '../../utils/avatarImage';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { formatNum } from '../../localization/translations';
import { ThemeId } from '../../types';
import { ConnectedAccountsSection } from './ConnectedAccountsSection';

export const ProfileSettingsView: React.FC<{ section: 'profile' | 'settings' }> = ({ section }) => {
  const {
    lang,
    setLang,
    t,
    themeId,
    setThemeId,
    colorMode,
    setColorMode,
    profile,
    user,
    saveProfile,
    deleteAccount,
    showToast,
  } = useApp();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [levelId, setLevelId] = useState(profile?.educationLevel || 'secondary');
  const [classId, setClassId] = useState(profile?.classId || 'class-10');
  const [groupName, setGroupName] = useState(profile?.groupName || 'science');
  const [educationBoard, setEducationBoard] = useState(profile?.educationBoard || 'dhaka');
  const [targetExam, setTargetExam] = useState(profile?.targetExam || '');
  const [targetYear, setTargetYear] = useState(profile?.targetYear || String(new Date().getFullYear() + 1));
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile?.dailyGoalMinutes || 60);
  const [bio, setBio] = useState(profile?.bio || '');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(profile?.selectedSubjects || ['physics', 'mathematics', 'ict']);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [perfMode, setPerfMode] = useState<'auto' | 'full' | 'lite'>(() => {
    try {
      const saved = localStorage.getItem('bp_perf_mode');
      return saved === 'full' || saved === 'lite' ? saved : 'auto';
    } catch {
      return 'auto';
    }
  });

  useEffect(() => {
    if (!profile) return;
    setFullName((prev) => prev || profile.fullName || '');
    setInstitution((prev) => prev || profile.institution || '');
    if (profile.educationLevel) setLevelId(profile.educationLevel);
    if (profile.classId) setClassId(profile.classId);
    if (profile.groupName) setGroupName(profile.groupName);
    if (profile.educationBoard) setEducationBoard(profile.educationBoard);
    if (profile.targetExam) setTargetExam(profile.targetExam);
    if (profile.targetYear) setTargetYear(profile.targetYear);
    if (typeof profile.dailyGoalMinutes === 'number') setDailyGoalMinutes(profile.dailyGoalMinutes);
    if (profile.bio) setBio(profile.bio);
    if (Array.isArray(profile.selectedSubjects) && profile.selectedSubjects.length > 0) {
      setSelectedSubjects(profile.selectedSubjects);
    }
  }, [profile?.uid, profile?.onboardingComplete]);

  const applyPerfMode = (next: 'auto' | 'full' | 'lite') => {
    setPerfMode(next);
    try {
      if (next === 'auto') localStorage.removeItem('bp_perf_mode');
      else localStorage.setItem('bp_perf_mode', next);
    } catch {
      // ignore storage errors
    }
    if (next === 'auto') {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
      const lowCpu = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      document.documentElement.dataset.perf = lowMem || lowCpu || reduced ? 'lite' : 'full';
    } else {
      document.documentElement.dataset.perf = next;
    }
    showToast(
      next === 'lite'
        ? lang === 'bn'
          ? 'লাইট স্মুথ মোড চালু হয়েছে (কম-পাওয়ার ডিভাইসের জন্য সেরা)।'
          : 'Lite Smooth Mode enabled for maximum smoothness.'
        : next === 'full'
        ? lang === 'bn'
          ? 'ফুল লিকুইড গ্লাস মোড চালু হয়েছে।'
          : 'Full Liquid Glass Mode enabled.'
        : lang === 'bn'
        ? 'অটো পারফরম্যান্স মোড চালু হয়েছে।'
        : 'Auto Performance Mode enabled.',
      'success'
    );
  };

  const selectedLevel = ACADEMIC_LEVELS.find((l) => l.id === levelId) || ACADEMIC_LEVELS[1];
  const selectedClass = selectedLevel.classes.find((c) => c.id === classId);
  const selectedBoardObj = BD_EDUCATION_BOARDS.find((b) => b.id === educationBoard);
  const selectedGroupObj = ACADEMIC_GROUPS.find((g) => g.id === groupName);

  const completionChecks = [
    Boolean(fullName.trim()),
    Boolean(institution.trim()),
    Boolean(levelId),
    Boolean(educationBoard),
    Boolean(targetExam.trim()),
    Boolean(dailyGoalMinutes >= 15),
    Boolean(bio.trim()),
    selectedSubjects.length > 0,
  ];
  const completionPct = Math.round((completionChecks.filter(Boolean).length / completionChecks.length) * 100);

  const toggleSubject = (id: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id].slice(0, 8)
    );
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file || !user?.uid) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast(lang === 'bn' ? 'কেবল JPEG, PNG বা WebP ছবি আপলোড করুন।' : 'Only JPEG, PNG, or WebP images allowed.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast(lang === 'bn' ? 'সর্বোচ্চ ১০MB আকারের ছবি দিন।' : 'Max image size is 10MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const compressedDataUrl = await compressAvatarToDataUrl(file);
      await saveProfile({ photoURL: compressedDataUrl });
      showToast(lang === 'bn' ? 'প্রোফাইল ছবি আপডেট হয়েছে।' : 'Profile photo updated.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveProfile({
        fullName: fullName.trim() || profile?.fullName || user?.displayName || 'Student',
        institution: institution.trim(),
        educationLevel: levelId,
        classId,
        groupName,
        educationBoard,
        targetExam: targetExam.trim(),
        targetYear: targetYear.trim(),
        dailyGoalMinutes: Math.max(15, Math.min(600, Number(dailyGoalMinutes) || 60)),
        bio: bio.trim(),
        selectedSubjects,
        preferredLanguage: lang,
        themeId,
        colorMode,
      });
      showToast(lang === 'bn' ? 'প্রোফাইল সংরক্ষিত হয়েছে।' : 'Profile updated.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportUserData = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), profile }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bongo-pathshala-profile.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const themes: { id: ThemeId; label: string; swatch: string }[] = [
    { id: 'bw', label: t.themes.bw, swatch: 'linear-gradient(135deg, #18181b 45%, #e2e8f0 100%)' },
    { id: 'ocean', label: t.themes.ocean, swatch: 'linear-gradient(135deg, #0071e3 45%, #bae6fd 100%)' },
    { id: 'green-red', label: t.themes['green-red'], swatch: 'linear-gradient(135deg, #006a4e 50%, #d92d20 100%)' },
    { id: 'orange', label: t.themes.orange, swatch: 'linear-gradient(135deg, #ea580c 45%, #fed7aa 100%)' },
  ];

  return (
    <div className="space-y-5 animate-page-in max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-primary">
          {section === 'profile' ? t.nav.profile : t.nav.settings}
        </h1>
        <p className="text-xs font-bold text-muted mt-1">{profile?.email} · {profile?.role}</p>
      </div>

      {/* Bold Academic Identity Card */}
      {section === 'profile' && (
        <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl btn-primary overflow-hidden flex items-center justify-center font-extrabold text-2xl shrink-0">
                {profile?.photoURL ? (
                  <img src={profile.photoURL} alt={profile.fullName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  (fullName || profile?.fullName || 'B').charAt(0).toUpperCase()
                )}
              </div>
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-extrabold text-primary">
                  {fullName || profile?.fullName || (lang === 'bn' ? 'শিক্ষার্থী' : 'Student')}
                </h2>
                <p className="text-xs font-bold text-secondary inline-flex items-center gap-1.5 flex-wrap">
                  <GraduationCap className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>{selectedClass ? (lang === 'bn' ? selectedClass.nameBn : selectedClass.nameEn) : ''}</span>
                  {selectedGroupObj && <span>· {lang === 'bn' ? selectedGroupObj.nameBn : selectedGroupObj.nameEn}</span>}
                  {selectedBoardObj && <span>· {lang === 'bn' ? selectedBoardObj.nameBn : selectedBoardObj.nameEn}</span>}
                </p>
                {targetExam && (
                  <p className="text-xs font-bold text-muted">
                    {lang === 'bn' ? 'লক্ষ্য:' : 'Target:'} {targetExam} {targetYear ? `(${targetYear})` : ''}
                  </p>
                )}
              </div>
            </div>

            <label className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs cursor-pointer">
              <Camera className="w-4 h-4" strokeWidth={2.4} />
              <span>{uploading ? '...' : lang === 'bn' ? 'ছবি পরিবর্তন' : 'Change Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="space-y-1.5 pt-3 border-t app-border">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-primary">
                <CheckCircle2 className="w-4 h-4" strokeWidth={2.4} />
                {t.dashboard.profileCompletion}
              </span>
              <span className="tabular-nums text-primary">{formatNum(completionPct, lang)}%</span>
            </div>
            <div className="h-2.5 rounded-full app-surface-alt overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${completionPct}%`, background: 'var(--accent)' }} />
            </div>
          </div>
        </div>
      )}

      {section === 'profile' && (
        <form onSubmit={(e) => void handleSaveProfile(e)} className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-extrabold text-primary">
            {lang === 'bn' ? 'শিক্ষার্থীর একাডেমিক তথ্য' : 'Bangladesh Academic Profile'}
          </h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{t.auth.fullName}</label>
              <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="app-input w-full px-4 py-3 rounded-2xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'শিক্ষা প্রতিষ্ঠান' : 'Institution'}</label>
              <input type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder={lang === 'bn' ? 'স্কুল / কলেজ / মাদ্রাসা / বিশ্ববিদ্যালয়' : 'School / College / University'} className="app-input w-full px-4 py-3 rounded-2xl text-sm" />
            </div>

            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'শিক্ষাস্তর' : 'Education Level'}</label>
              <select
                value={levelId}
                onChange={(e) => {
                  setLevelId(e.target.value);
                  const lvl = ACADEMIC_LEVELS.find((l) => l.id === e.target.value);
                  if (lvl) setClassId(lvl.classes[0].id);
                }}
                className="app-input w-full px-4 py-3 rounded-2xl text-sm"
              >
                {ACADEMIC_LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>{lang === 'bn' ? l.nameBn : l.nameEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'শ্রেণি / ধারা' : 'Class / Track'}</label>
              <select value={classId} onChange={(e) => setClassId(e.target.value)} className="app-input w-full px-4 py-3 rounded-2xl text-sm">
                {selectedLevel.classes.map((c) => (
                  <option key={c.id} value={c.id}>{lang === 'bn' ? c.nameBn : c.nameEn}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'বিভাগ (Group)' : 'Academic Group'}</label>
              <select value={groupName} onChange={(e) => setGroupName(e.target.value)} className="app-input w-full px-4 py-3 rounded-2xl text-sm">
                {ACADEMIC_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>{lang === 'bn' ? g.nameBn : g.nameEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'শিক্ষা বোর্ড' : 'Education Board'}</label>
              <select value={educationBoard} onChange={(e) => setEducationBoard(e.target.value)} className="app-input w-full px-4 py-3 rounded-2xl text-sm">
                {BD_EDUCATION_BOARDS.map((b) => (
                  <option key={b.id} value={b.id}>{lang === 'bn' ? b.nameBn : b.nameEn}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'টার্গেট পরীক্ষা' : 'Target Exam'}</label>
              <input type="text" value={targetExam} onChange={(e) => setTargetExam(e.target.value)} placeholder="SSC / HSC / BUET / Medical / BCS" className="app-input w-full px-4 py-3 rounded-2xl text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'লক্ষ্য বছর' : 'Target Year'}</label>
                <input type="text" value={targetYear} onChange={(e) => setTargetYear(e.target.value)} placeholder="2026" className="app-input w-full px-3.5 py-3 rounded-2xl text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'দৈনিক মি.' : 'Daily Min'}</label>
                <input type="number" min={15} max={600} value={dailyGoalMinutes} onChange={(e) => setDailyGoalMinutes(Number(e.target.value))} className="app-input w-full px-3.5 py-3 rounded-2xl text-sm tabular-nums" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-secondary mb-1.5">{lang === 'bn' ? 'নিজের সম্পর্কে / পড়ার লক্ষ্য' : 'Short Bio / Study Motto'}</label>
            <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={lang === 'bn' ? 'প্রতিদিন নিয়মিত পড়ব ও নিজেকে উন্নত করব।' : 'Consistent daily revision towards GPA 5.00.'} className="app-input w-full px-4 py-3 rounded-2xl text-sm" />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-secondary">{lang === 'bn' ? 'প্রিয় / প্রধান বিষয়সমূহ' : 'Focus Subjects'}</label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_CATALOG.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleSubject(s.id)}
                  className={`px-3.5 py-2 rounded-2xl text-xs cursor-pointer ${selectedSubjects.includes(s.id) ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {lang === 'bn' ? s.nameBn : s.nameEn}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t app-border">
            <button type="button" onClick={exportUserData} className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs cursor-pointer">
              <Download className="w-4 h-4" strokeWidth={2.4} />
              <span>{lang === 'bn' ? 'ডেটা এক্সপোর্ট' : 'Export Data'}</span>
            </button>
            <button type="submit" disabled={saving} className="btn-primary px-7 py-3 rounded-2xl text-sm cursor-pointer disabled:opacity-60">
              {saving ? '...' : t.save}
            </button>
          </div>
        </form>
      )}

      {/* Connected Accounts: Email & Google Sign-In */}
      <ConnectedAccountsSection />

      {/* Theme, Mode & Language Settings */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-6">
        <div className="space-y-3">
          <h2 className="text-base font-bold text-primary">
            {lang === 'bn' ? 'লিকুইড গ্লাস থিম (৮টি ভ্যারিয়েন্ট)' : 'Liquid Glass Themes (8 Variants)'}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {themes.map((th) => (
              <button
                key={th.id}
                onClick={() => setThemeId(th.id)}
                className={`p-4 rounded-2xl flex items-center gap-3 text-xs cursor-pointer ${
                  themeId === th.id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <span className="w-7 h-7 rounded-xl border border-black/20 shrink-0" style={{ background: th.swatch }} />
                <span>{th.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t app-border">
          <h2 className="text-base font-extrabold text-primary">
            {lang === 'bn' ? 'ডিসপ্লে মোড' : 'Display Mode'}
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => setColorMode('light')}
              className={`px-5 py-3 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer ${colorMode === 'light' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Sun className="w-4 h-4" strokeWidth={2.4} />
              <span>{t.themes.light}</span>
            </button>
            <button
              onClick={() => setColorMode('dark')}
              className={`px-5 py-3 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer ${colorMode === 'dark' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Moon className="w-4 h-4" strokeWidth={2.4} />
              <span>{t.themes.dark}</span>
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t app-border">
          <div className="space-y-0.5">
            <h2 className="text-base font-extrabold text-primary inline-flex items-center gap-2">
              <Gauge className="w-4 h-4" strokeWidth={2.3} />
              <span>{lang === 'bn' ? 'পারফরম্যান্স ও গ্লাস মোড' : 'Performance & Glass Mode'}</span>
            </h2>
            <p className="text-xs text-muted">
              {lang === 'bn'
                ? 'কম র‍্যাম বা পুরোনো ফোনে ল্যাগ কমাতে লাইট স্মুথ মোড বেছে নিন।'
                : 'Use Lite Smooth Mode on older or low-memory devices for zero lag.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {[
              { id: 'auto' as const, bn: 'অটো (স্মার্ট)', en: 'Auto (Smart)' },
              { id: 'full' as const, bn: 'ফুল লিকুইড গ্লাস', en: 'Full Liquid Glass' },
              { id: 'lite' as const, bn: 'লাইট স্মুথ (লো-ডিভাইস)', en: 'Lite Smooth (Low Device)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyPerfMode(opt.id)}
                className={`px-4 py-2.5 rounded-2xl text-xs whitespace-nowrap cursor-pointer ${
                  perfMode === opt.id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {lang === 'bn' ? opt.bn : opt.en}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t app-border">
          <h2 className="text-base font-extrabold text-primary">
            {lang === 'bn' ? 'ভাষা নির্বাচন' : 'App Language'}
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => setLang('bn')}
              className={`px-5 py-3 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer ${lang === 'bn' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Globe className="w-4 h-4" strokeWidth={2.4} />
              <span>বাংলা (Hind Siliguri)</span>
            </button>
            <button
              onClick={() => setLang('en')}
              className={`px-5 py-3 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer ${lang === 'en' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Globe className="w-4 h-4" strokeWidth={2.4} />
              <span>English (Times New Roman)</span>
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t app-border">
          <h2 className="text-base font-extrabold text-primary">
            {lang === 'bn' ? 'অ্যাপ ইনস্টল ও আপডেট' : 'Install & Update App'}
          </h2>
          <p className="text-xs text-secondary">
            {lang === 'bn'
              ? 'ফোন বা কম্পিউটারে অ্যাপ হিসেবে ইনস্টল করুন এবং যেকোনো সময় নতুন সংস্করণ চেক করুন।'
              : 'Install Bongo Pathshala on your device home screen and check for new app updates anytime.'}
          </p>
          <PWAInstallButton />
        </div>
      </div>

      {/* Account deletion */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-extrabold" style={{ color: 'var(--status-err)' }}>
          {lang === 'bn' ? 'অ্যাকাউন্ট মুছে ফেলুন' : 'Delete Account'}
        </h2>
        <p className="text-xs text-secondary">
          {lang === 'bn'
            ? 'এই কাজটি স্থায়ীভাবে আপনার প্রোফাইল ও লগইন মুছে ফেলবে।'
            : 'Permanently removes your profile and authentication account.'}
        </p>
        {!confirmDelete ? (
          <button
            onClick={() => setConfirmDelete(true)}
            className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs cursor-pointer"
            style={{ color: 'var(--status-err)' }}
          >
            <Trash2 className="w-4 h-4" strokeWidth={2.4} />
            <span>{lang === 'bn' ? 'অ্যাকাউন্ট ডিলিট করুন' : 'Delete My Account'}</span>
          </button>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={async () => {
                try {
                  await deleteAccount();
                } catch (err) {
                  showToast(formatFirebaseError(err, lang), 'error');
                }
              }}
              className="btn-accent-danger px-5 py-2.5 rounded-2xl text-xs cursor-pointer"
            >
              {lang === 'bn' ? 'হ্যাঁ, স্থায়ীভাবে মুছুন' : 'Confirm Permanent Delete'}
            </button>
            <button onClick={() => setConfirmDelete(false)} className="btn-secondary px-4 py-2.5 rounded-2xl text-xs cursor-pointer">
              {t.cancel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
