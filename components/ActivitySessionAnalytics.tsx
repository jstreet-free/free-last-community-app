import React, { useState, useMemo } from 'react';
import { Activity, Booking, User } from '../types';
import { COLORS } from '../constants';
import { classifyEthnicity, CONTINENTAL_CATEGORIES, calculateAgeFromDob } from '../views/SocialImpactPanel';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area
} from 'recharts';
import {
  Calendar,
  Users,
  TrendingUp,
  TrendingDown,
  Filter,
  Download,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  BarChart3,
  PieChart as PieChartIcon,
  Sparkles,
  ArrowUpDown,
  ChevronRight,
  RotateCcw,
  Utensils
} from 'lucide-react';

interface ActivitySessionAnalyticsProps {
  activities: Activity[];
  bookings: Booking[];
  users: User[];
}

type TimeframeMode = 'last_session' | 'week' | 'month' | 'custom' | 'all';
type CountScope = 'attended' | 'all_active';

interface ResolvedAttendee {
  booking: Booking;
  participantName: string;
  age: number | null;
  ageGroup: string;
  ethnicityRaw: string;
  ethnicityContinent: string;
  ethnicityColor: string;
  gender: string;
  personRole: 'Child' | 'Teenager' | 'Household Adult' | 'Adult Member' | 'Unlinked';
  activityTitle: string;
  activityCategory: string;
  sessionDate: string;
  attendedStatus: 'attended' | 'absent' | 'unmarked';
}

interface ActivityComparisonRow {
  id: string;
  title: string;
  category: string;
  time: string;
  ageRange: string;
  includesFood: boolean;
  capacity: number;
  sessionsHeld: number;
  totalBooked: number;
  attendedCount: number;
  absentCount: number;
  unmarkedCount: number;
  attendanceRate: number; // attended / (attended + absent) if marked > 0, else 0
  fillRate: number; // attended / (capacity * max(1, sessionsHeld))
  avgPerSession: number;
  performanceTier: 'well_attended' | 'moderate' | 'low_or_none';
  lastSessionDate: string;
}

const parseLocalDate = (dateStr?: string): Date | null => {
  if (!dateStr) return null;
  const dateOnly = dateStr.split('T')[0].trim();
  const parts = dateOnly.split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
      return new Date(year, month, day, 12, 0, 0);
    }
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
};

const formatLocalDateStr = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (dateStr?: string): string => {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr || 'N/A';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const normalizeName = (name?: string): string => {
  return (name || '')
    .toLowerCase()
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const getGenderColor = (gender: string): string => {
  const g = gender.toLowerCase();
  if (g === 'female') return '#ec4899';
  if (g === 'male') return '#0ea5e9';
  if (g === 'non-binary') return '#8b5cf6';
  if (g === 'other') return '#f59e0b';
  if (g === 'prefer not to say') return '#64748b';
  return '#cbd5e1';
};

const normalizeGender = (raw?: string): string => {
  const clean = (raw || '').trim();
  if (!clean) return 'Not Recorded';
  const lower = clean.toLowerCase();
  if (lower === 'f' || lower === 'female' || lower === 'girl' || lower === 'woman') return 'Female';
  if (lower === 'm' || lower === 'male' || lower === 'boy' || lower === 'man') return 'Male';
  if (lower.includes('non-binary') || lower.includes('non binary')) return 'Non-binary';
  if (lower.includes('prefer not')) return 'Prefer not to say';
  if (lower === 'other') return 'Other';
  return clean;
};

const getAgeBracketLabel = (age: number | null): string => {
  if (age === null || isNaN(age)) return 'Not Recorded';
  if (age <= 4) return '0-4 yrs';
  if (age <= 8) return '5-8 yrs';
  if (age <= 11) return '9-11 yrs';
  if (age <= 14) return '12-14 yrs';
  if (age <= 17) return '15-17 yrs';
  if (age <= 24) return '18-24 yrs';
  if (age <= 44) return '25-44 yrs';
  if (age <= 64) return '45-64 yrs';
  return '65+ yrs';
};

const getTimeOfDayBucket = (timeStr?: string): 'Morning' | 'Afternoon' | 'Evening' | 'Flexible' => {
  if (!timeStr) return 'Flexible';
  const match = timeStr.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return 'Flexible';
  let hour = parseInt(match[1], 10);
  const meridiem = (match[3] || '').toLowerCase();
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  return 'Evening';
};

const CATEGORY_COLORS: Record<string, string> = {
  youth: '#f47920',
  sports: '#10b981',
  community: '#0ea5e9',
  education: '#8b5cf6'
};

const AGE_BRACKET_META = [
  { key: '0-4 yrs', label: 'Early Years (0-4)', color: '#f97316' },
  { key: '5-8 yrs', label: 'Junior (5-8)', color: '#f47920' },
  { key: '9-11 yrs', label: 'Upper Primary (9-11)', color: '#2b337e' },
  { key: '12-14 yrs', label: 'Early Teen (12-14)', color: '#0284c7' },
  { key: '15-17 yrs', label: 'Senior Youth (15-17)', color: '#00aeef' },
  { key: '18-24 yrs', label: 'Young Adult (18-24)', color: '#10b981' },
  { key: '25-44 yrs', label: 'Adult (25-44)', color: '#6366f1' },
  { key: '45-64 yrs', label: 'Mature (45-64)', color: '#8b5cf6' },
  { key: '65+ yrs', label: 'Senior (65+)', color: '#ec4899' },
  { key: 'Not Recorded', label: 'Not Recorded', color: '#cbd5e1' }
];

export const ActivitySessionAnalytics: React.FC<ActivitySessionAnalyticsProps> = ({
  activities = [],
  bookings = [],
  users = []
}) => {
  const todayStr = useMemo(() => formatLocalDateStr(new Date()), []);
  const thirtyDaysAgoStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return formatLocalDateStr(d);
  }, []);

  const [timeframe, setTimeframe] = useState<TimeframeMode>('month');
  const [customStartDate, setCustomStartDate] = useState<string>(thirtyDaysAgoStr);
  const [customEndDate, setCustomEndDate] = useState<string>(todayStr);
  const [selectedLastSessionKey, setSelectedLastSessionKey] = useState<string>('latest_all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedActivityFilter, setSelectedActivityFilter] = useState<string>('all');
  const [countScope, setCountScope] = useState<CountScope>(() => {
    const hasAttended = bookings.some(b => b.status !== 'cancelled' && b.attended === true);
    return hasAttended ? 'attended' : 'all_active';
  });
  const [ethnicityMode, setEthnicityMode] = useState<'continental' | 'specific'>('continental');
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<'attended_desc' | 'attended_asc' | 'rate_desc' | 'booked_desc'>('attended_desc');

  // All non-cancelled bookings sorted newest first
  const activeBookings = useMemo(() => {
    return (bookings || []).filter(b => b.status !== 'cancelled');
  }, [bookings]);

  // Build list of distinct individual dated sessions (for "Last Session" picker)
  const distinctSessionsList = useMemo(() => {
    const map = new Map<string, { key: string; date: string; sessionId: string; title: string; count: number; attendedCount: number }>();
    activeBookings.forEach(b => {
      if (!b.sessionDate) return;
      const key = `${b.sessionDate}__${b.sessionId}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          date: b.sessionDate,
          sessionId: b.sessionId,
          title: b.sessionTitle || activities.find(a => a.id === b.sessionId)?.title || 'Session',
          count: 0,
          attendedCount: 0
        });
      }
      const entry = map.get(key)!;
      entry.count++;
      if (b.attended === true) entry.attendedCount++;
    });

    return Array.from(map.values()).sort((a, b) => {
      const da = parseLocalDate(a.date)?.getTime() || 0;
      const db = parseLocalDate(b.date)?.getTime() || 0;
      return db - da;
    });
  }, [activeBookings, activities]);

  // Latest session date (prefer most recent date <= today, else latest date overall)
  const latestSessionDate = useMemo(() => {
    if (distinctSessionsList.length === 0) return todayStr;
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);
    const pastOrToday = distinctSessionsList.filter(s => {
      const d = parseLocalDate(s.date);
      return d && d <= todayEnd;
    });
    return (pastOrToday[0] || distinctSessionsList[0]).date;
  }, [distinctSessionsList, todayStr]);

  // Compute active date range boundaries
  const dateRangeInfo = useMemo(() => {
    const now = new Date();
    now.setHours(23, 59, 59, 999);

    if (timeframe === 'last_session') {
      if (selectedLastSessionKey !== 'latest_all') {
        const chosen = distinctSessionsList.find(s => s.key === selectedLastSessionKey);
        if (chosen) {
          return {
            startStr: chosen.date,
            endStr: chosen.date,
            specificSessionId: chosen.sessionId,
            label: `${formatDisplayDate(chosen.date)} · ${chosen.title}`
          };
        }
      }
      return {
        startStr: latestSessionDate,
        endStr: latestSessionDate,
        specificSessionId: null as string | null,
        label: `Last Session Date (${formatDisplayDate(latestSessionDate)})`
      };
    }

    if (timeframe === 'week') {
      const start = new Date();
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      const startStr = formatLocalDateStr(start);
      return {
        startStr,
        endStr: todayStr,
        specificSessionId: null as string | null,
        label: `Last 7 Days (${formatDisplayDate(startStr)} – ${formatDisplayDate(todayStr)})`
      };
    }

    if (timeframe === 'month') {
      const start = new Date();
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      const startStr = formatLocalDateStr(start);
      return {
        startStr,
        endStr: todayStr,
        specificSessionId: null as string | null,
        label: `Last 30 Days (${formatDisplayDate(startStr)} – ${formatDisplayDate(todayStr)})`
      };
    }

    if (timeframe === 'custom') {
      const startStr = customStartDate || thirtyDaysAgoStr;
      const endStr = customEndDate || todayStr;
      return {
        startStr: startStr <= endStr ? startStr : endStr,
        endStr: startStr <= endStr ? endStr : startStr,
        specificSessionId: null as string | null,
        label: `${formatDisplayDate(startStr)} – ${formatDisplayDate(endStr)}`
      };
    }

    return {
      startStr: '1900-01-01',
      endStr: '2999-12-31',
      specificSessionId: null as string | null,
      label: 'All Recorded Sessions'
    };
  }, [timeframe, selectedLastSessionKey, distinctSessionsList, latestSessionDate, todayStr, customStartDate, customEndDate, thirtyDaysAgoStr]);

  // Filter bookings by timeframe + category
  const timeframeBookings = useMemo(() => {
    const startMs = parseLocalDate(dateRangeInfo.startStr)?.setHours(0, 0, 0, 0) ?? 0;
    const endMs = parseLocalDate(dateRangeInfo.endStr)?.setHours(23, 59, 59, 999) ?? Number.MAX_SAFE_INTEGER;

    return activeBookings.filter(b => {
      if (dateRangeInfo.specificSessionId && b.sessionId !== dateRangeInfo.specificSessionId) {
        return false;
      }
      const bDate = parseLocalDate(b.sessionDate);
      if (!bDate) return timeframe === 'all';
      const ms = bDate.getTime();
      if (ms < startMs || ms > endMs) return false;

      if (selectedCategory !== 'all') {
        const act = activities.find(a => a.id === b.sessionId);
        const cat = (act?.category || 'community').toLowerCase();
        if (cat !== selectedCategory) return false;
      }
      return true;
    });
  }, [activeBookings, dateRangeInfo, timeframe, selectedCategory, activities]);

  // Fast user lookup map + name index across all users, children, teens, and household adults
  const resolveParticipantDemographics = useMemo(() => {
    const userById = new Map<string, User>();
    users.forEach(u => userById.set(u.id, u));

    interface PersonRecord {
      nameNorm: string;
      age: number | null;
      ethnicity: string;
      gender: string;
      role: ResolvedAttendee['personRole'];
    }

    const extractFromUser = (u: User): PersonRecord[] => {
      const list: PersonRecord[] = [];
      const p = u.profile;
      const fallbackEth = p?.ethnicity || '';

      if (p?.children && Array.isArray(p.children)) {
        p.children.forEach(c => {
          list.push({
            nameNorm: normalizeName(c.name),
            age: calculateAgeFromDob(c.dob, c.age),
            ethnicity: c.ethnicity || fallbackEth,
            gender: normalizeGender(c.gender),
            role: 'Child'
          });
        });
      }

      if (p?.teenagerDetails && (p.teenagerDetails.name || u.name)) {
        const td = p.teenagerDetails;
        list.push({
          nameNorm: normalizeName(td.name || u.name),
          age: calculateAgeFromDob(td.dob, td.age),
          ethnicity: td.ethnicity || fallbackEth,
          gender: normalizeGender(td.gender || p.gender),
          role: 'Teenager'
        });
      }

      const otherAdults = p?.householdAdults || p?.otherAdults || [];
      otherAdults.forEach(a => {
        list.push({
          nameNorm: normalizeName(a.name),
          age: calculateAgeFromDob((a as any).dob, (a as any).age),
          ethnicity: a.ethnicity || fallbackEth,
          gender: normalizeGender(a.gender),
          role: 'Household Adult'
        });
      });

      const primaryNames = [p?.parentName, u.name].filter(Boolean) as string[];
      primaryNames.forEach(nm => {
        list.push({
          nameNorm: normalizeName(nm),
          age: calculateAgeFromDob(p?.dob, p?.age),
          ethnicity: fallbackEth,
          gender: normalizeGender(p?.gender),
          role: 'Adult Member'
        });
      });

      return list;
    };

    const allPeopleRecords: PersonRecord[] = [];
    users.forEach(u => {
      allPeopleRecords.push(...extractFromUser(u));
    });

    return (booking: Booking): Omit<PersonRecord, 'nameNorm'> => {
      const targetNorm = normalizeName(booking.participantName);
      const owner = booking.userId ? userById.get(booking.userId) : undefined;

      if (owner) {
        const ownerRecords = extractFromUser(owner);
        const exact = ownerRecords.find(r => r.nameNorm && r.nameNorm === targetNorm);
        if (exact) return exact;
        const partial = ownerRecords.find(r => r.nameNorm && targetNorm && (r.nameNorm.includes(targetNorm) || targetNorm.includes(r.nameNorm)));
        if (partial) return partial;
        // Fallback to owner's primary ethnicity if participant is a household member not cleanly matched
        if (owner.profile?.ethnicity || owner.profile?.gender) {
          return {
            age: null,
            ethnicity: owner.profile?.ethnicity || '',
            gender: 'Not Recorded',
            role: 'Unlinked'
          };
        }
      }

      // Cross-directory match (helpful for manual admin bookings)
      const globalExact = allPeopleRecords.find(r => r.nameNorm && r.nameNorm === targetNorm);
      if (globalExact) return globalExact;

      return {
        age: null,
        ethnicity: '',
        gender: 'Not Recorded',
        role: 'Unlinked'
      };
    };
  }, [users]);

  // Resolve all timeframe bookings with full demographic attributes
  const resolvedTimeframeRecords: ResolvedAttendee[] = useMemo(() => {
    return timeframeBookings.map(b => {
      const demo = resolveParticipantDemographics(b);
      const ethClean = (demo.ethnicity || '').trim();
      const cat = classifyEthnicity(ethClean);
      const act = activities.find(a => a.id === b.sessionId);
      const attendedStatus: ResolvedAttendee['attendedStatus'] =
        b.attended === true ? 'attended' : b.attended === false ? 'absent' : 'unmarked';

      return {
        booking: b,
        participantName: b.participantName || b.bookerName || 'Participant',
        age: demo.age,
        ageGroup: getAgeBracketLabel(demo.age),
        ethnicityRaw: ethClean || 'Not Recorded',
        ethnicityContinent: ethClean ? cat.shortName : 'Not Recorded',
        ethnicityColor: ethClean ? cat.color : '#cbd5e1',
        gender: demo.gender,
        personRole: demo.role,
        activityTitle: act?.title || b.sessionTitle || 'Unknown Activity',
        activityCategory: (act?.category || 'community').toLowerCase(),
        sessionDate: b.sessionDate || '',
        attendedStatus
      };
    });
  }, [timeframeBookings, resolveParticipantDemographics, activities]);

  // Build Activity Comparison Data (including activities with 0 bookings / 0 attendance!)
  const activityComparisonRows: ActivityComparisonRow[] = useMemo(() => {
    const map = new Map<string, ActivityComparisonRow>();

    // Seed with catalog activities matching category filter (so 0-attendance activities appear!)
    activities.forEach(act => {
      const cat = (act.category || 'community').toLowerCase();
      if (selectedCategory !== 'all' && cat !== selectedCategory) return;
      if (dateRangeInfo.specificSessionId && act.id !== dateRangeInfo.specificSessionId) return;

      // For Last Session mode (all on latest date), only include activities that either have bookings on that date or are weekly/dated on that day
      if (timeframe === 'last_session' && !dateRangeInfo.specificSessionId) {
        const hasBookingOnDate = timeframeBookings.some(b => b.sessionId === act.id);
        const actDate = parseLocalDate(act.date);
        const targetDate = parseLocalDate(dateRangeInfo.startStr);
        const sameWeekday = act.frequency === 'weekly' && actDate && targetDate && actDate.getDay() === targetDate.getDay();
        const sameExactDate = act.date === dateRangeInfo.startStr;
        if (!hasBookingOnDate && !sameWeekday && !sameExactDate) return;
      }

      map.set(act.id, {
        id: act.id,
        title: act.title,
        category: cat,
        time: act.time || 'Flexible',
        ageRange: act.ageRange || 'All Ages',
        includesFood: Boolean(act.includesFood),
        capacity: Number(act.capacity) || 20,
        sessionsHeld: 0,
        totalBooked: 0,
        attendedCount: 0,
        absentCount: 0,
        unmarkedCount: 0,
        attendanceRate: 0,
        fillRate: 0,
        avgPerSession: 0,
        performanceTier: 'low_or_none',
        lastSessionDate: act.date || ''
      });
    });

    // Populate with bookings from timeframe
    const sessionDatesByActivity = new Map<string, Set<string>>();
    timeframeBookings.forEach(b => {
      const sid = b.sessionId || b.sessionTitle || 'unknown';
      if (!map.has(sid)) {
        map.set(sid, {
          id: sid,
          title: b.sessionTitle || 'Archived Session',
          category: 'community',
          time: b.sessionTime || 'Flexible',
          ageRange: 'All Ages',
          includesFood: false,
          capacity: 20,
          sessionsHeld: 0,
          totalBooked: 0,
          attendedCount: 0,
          absentCount: 0,
          unmarkedCount: 0,
          attendanceRate: 0,
          fillRate: 0,
          avgPerSession: 0,
          performanceTier: 'low_or_none',
          lastSessionDate: b.sessionDate || ''
        });
      }
      const row = map.get(sid)!;
      row.totalBooked++;
      if (b.attended === true) row.attendedCount++;
      else if (b.attended === false) row.absentCount++;
      else row.unmarkedCount++;

      if (b.sessionDate) {
        if (!sessionDatesByActivity.has(sid)) sessionDatesByActivity.set(sid, new Set());
        sessionDatesByActivity.get(sid)!.add(b.sessionDate);
        if (!row.lastSessionDate || b.sessionDate > row.lastSessionDate) {
          row.lastSessionDate = b.sessionDate;
        }
      }
    });

    const result = Array.from(map.values()).map(row => {
      const datesCount = sessionDatesByActivity.get(row.id)?.size || 1;
      row.sessionsHeld = datesCount;
      const markedTotal = row.attendedCount + row.absentCount;
      row.attendanceRate = markedTotal > 0 ? Math.round((row.attendedCount / markedTotal) * 100) : 0;
      const effectiveCount = countScope === 'attended' ? row.attendedCount : row.totalBooked;
      const totalCapacity = Math.max(1, row.capacity * datesCount);
      row.fillRate = Math.min(100, Math.round((effectiveCount / totalCapacity) * 100));
      row.avgPerSession = Number((effectiveCount / datesCount).toFixed(1));

      if (effectiveCount === 0 || row.fillRate < 25) {
        row.performanceTier = 'low_or_none';
      } else if (row.fillRate >= 60 || (markedTotal > 0 && row.attendanceRate >= 75)) {
        row.performanceTier = 'well_attended';
      } else {
        row.performanceTier = 'moderate';
      }
      return row;
    });

    return result.sort((a, b) => {
      const aMetric = countScope === 'attended' ? a.attendedCount : a.totalBooked;
      const bMetric = countScope === 'attended' ? b.attendedCount : b.totalBooked;
      if (sortBy === 'attended_desc') return bMetric - aMetric || b.totalBooked - a.totalBooked;
      if (sortBy === 'attended_asc') return aMetric - bMetric || a.totalBooked - b.totalBooked;
      if (sortBy === 'rate_desc') return b.attendanceRate - a.attendanceRate || bMetric - aMetric;
      return b.totalBooked - a.totalBooked;
    });
  }, [activities, timeframeBookings, selectedCategory, timeframe, dateRangeInfo, countScope, sortBy]);

  // Records scoped to selected activity drill-down + countScope (attended vs all_active)
  const scopedDemographicRecords = useMemo(() => {
    return resolvedTimeframeRecords.filter(r => {
      if (selectedActivityFilter !== 'all' && r.booking.sessionId !== selectedActivityFilter) {
        return false;
      }
      if (countScope === 'attended') {
        return r.attendedStatus === 'attended';
      }
      return true;
    });
  }, [resolvedTimeframeRecords, selectedActivityFilter, countScope]);

  // Overall KPI metrics
  const kpiStats = useMemo(() => {
    const recordsForCounts = selectedActivityFilter === 'all'
      ? resolvedTimeframeRecords
      : resolvedTimeframeRecords.filter(r => r.booking.sessionId === selectedActivityFilter);

    const totalBooked = recordsForCounts.length;
    const totalAttended = recordsForCounts.filter(r => r.attendedStatus === 'attended').length;
    const totalAbsent = recordsForCounts.filter(r => r.attendedStatus === 'absent').length;
    const totalUnmarked = recordsForCounts.filter(r => r.attendedStatus === 'unmarked').length;
    const markedTotal = totalAttended + totalAbsent;
    const attendanceRate = markedTotal > 0 ? Math.round((totalAttended / markedTotal) * 100) : null;

    const uniqueNames = new Set(scopedDemographicRecords.map(r => normalizeName(r.participantName)).filter(Boolean));

    const sortedBest = [...activityComparisonRows].sort((a, b) => {
      const av = countScope === 'attended' ? a.attendedCount : a.totalBooked;
      const bv = countScope === 'attended' ? b.attendedCount : b.totalBooked;
      return bv - av;
    });
    const topActivity = sortedBest[0] || null;
    const lowActivities = sortedBest.filter(a => (countScope === 'attended' ? a.attendedCount : a.totalBooked) === 0 || a.performanceTier === 'low_or_none');
    const lowestActivity = sortedBest.length > 0 ? sortedBest[sortedBest.length - 1] : null;

    return {
      totalBooked,
      totalAttended,
      totalAbsent,
      totalUnmarked,
      attendanceRate,
      uniquePeopleCount: uniqueNames.size,
      activeCount: scopedDemographicRecords.length,
      topActivity,
      lowestActivity,
      lowActivityCount: lowActivities.length
    };
  }, [resolvedTimeframeRecords, scopedDemographicRecords, selectedActivityFilter, activityComparisonRows, countScope]);

  // Demographic Charts Data: Age, Ethnicity, Gender
  const demographicBreakdowns = useMemo(() => {
    const total = scopedDemographicRecords.length;

    // 1. Ages
    const ageBucketCounts: Record<string, number> = {};
    const validAges: number[] = [];
    scopedDemographicRecords.forEach(r => {
      ageBucketCounts[r.ageGroup] = (ageBucketCounts[r.ageGroup] || 0) + 1;
      if (r.age !== null && !isNaN(r.age)) validAges.push(r.age);
    });

    const ageChartData = AGE_BRACKET_META
      .map(m => ({
        name: m.key,
        label: m.label,
        count: ageBucketCounts[m.key] || 0,
        color: m.color,
        percentage: total > 0 ? Math.round(((ageBucketCounts[m.key] || 0) / total) * 100) : 0
      }))
      .filter(item => item.name !== 'Not Recorded' || item.count > 0);

    const sortedAges = [...validAges].sort((a, b) => a - b);
    const avgAge = validAges.length > 0 ? (validAges.reduce((s, a) => s + a, 0) / validAges.length).toFixed(1) : '—';
    const minAge = sortedAges.length > 0 ? sortedAges[0] : null;
    const maxAge = sortedAges.length > 0 ? sortedAges[sortedAges.length - 1] : null;
    const youthCount = validAges.filter(a => a < 18).length;
    const adultCount = validAges.filter(a => a >= 18).length;

    // 2. Ethnicities (Continental + Specific)
    const continentalMap: Record<string, { name: string; count: number; color: string }> = {};
    CONTINENTAL_CATEGORIES.forEach(c => {
      continentalMap[c.shortName] = { name: c.shortName, count: 0, color: c.color };
    });
    continentalMap['Not Recorded'] = { name: 'Not Recorded', count: 0, color: '#cbd5e1' };

    const specificEthMap: Record<string, { name: string; count: number; color: string }> = {};

    scopedDemographicRecords.forEach(r => {
      if (continentalMap[r.ethnicityContinent]) {
        continentalMap[r.ethnicityContinent].count++;
      } else {
        continentalMap['Not Recorded'].count++;
      }

      const rawKey = r.ethnicityRaw || 'Not Recorded';
      if (!specificEthMap[rawKey]) {
        specificEthMap[rawKey] = { name: rawKey, count: 0, color: r.ethnicityColor };
      }
      specificEthMap[rawKey].count++;
    });

    const continentalEthnicityData = Object.values(continentalMap)
      .filter(item => item.count > 0)
      .map(item => ({
        ...item,
        percentage: total > 0 ? Math.round((item.count / total) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const specificEthnicityData = Object.values(specificEthMap)
      .map(item => ({
        ...item,
        percentage: total > 0 ? Math.round((item.count / total) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);

    // 3. Genders
    const genderCounts: Record<string, number> = {};
    scopedDemographicRecords.forEach(r => {
      const g = r.gender || 'Not Recorded';
      genderCounts[g] = (genderCounts[g] || 0) + 1;
    });

    const genderData = Object.entries(genderCounts)
      .map(([name, count]) => ({
        name,
        count,
        color: getGenderColor(name),
        percentage: total > 0 ? Math.round((count / total) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const recordedGenderCount = scopedDemographicRecords.filter(r => r.gender !== 'Not Recorded').length;

    return {
      total,
      ageChartData,
      avgAge,
      minAge,
      maxAge,
      youthCount,
      adultCount,
      knownAgeCount: validAges.length,
      continentalEthnicityData,
      specificEthnicityData,
      genderData,
      recordedGenderCount
    };
  }, [scopedDemographicRecords]);

  // Trends & Similarities Analysis (Over Time, Category, Weekday, Time of Day, Food)
  const trendsAnalysis = useMemo(() => {
    // 1. Timeline Trend by Session Date
    const byDateMap = new Map<string, { date: string; displayDate: string; attended: number; absent: number; unmarked: number; total: number }>();
    resolvedTimeframeRecords.forEach(r => {
      if (!r.sessionDate) return;
      if (!byDateMap.has(r.sessionDate)) {
        const d = parseLocalDate(r.sessionDate);
        byDateMap.set(r.sessionDate, {
          date: r.sessionDate,
          displayDate: d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : r.sessionDate,
          attended: 0,
          absent: 0,
          unmarked: 0,
          total: 0
        });
      }
      const entry = byDateMap.get(r.sessionDate)!;
      entry.total++;
      if (r.attendedStatus === 'attended') entry.attended++;
      else if (r.attendedStatus === 'absent') entry.absent++;
      else entry.unmarked++;
    });
    const timelineData = Array.from(byDateMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // 2. Category Comparison
    const categoryStatsMap: Record<string, { category: string; label: string; attended: number; booked: number; sessions: number; color: string }> = {
      youth: { category: 'youth', label: 'Youth', attended: 0, booked: 0, sessions: 0, color: CATEGORY_COLORS.youth },
      sports: { category: 'sports', label: 'Sports', attended: 0, booked: 0, sessions: 0, color: CATEGORY_COLORS.sports },
      community: { category: 'community', label: 'Community', attended: 0, booked: 0, sessions: 0, color: CATEGORY_COLORS.community },
      education: { category: 'education', label: 'Education', attended: 0, booked: 0, sessions: 0, color: CATEGORY_COLORS.education }
    };
    activityComparisonRows.forEach(row => {
      const cat = row.category in categoryStatsMap ? row.category : 'community';
      categoryStatsMap[cat].attended += row.attendedCount;
      categoryStatsMap[cat].booked += row.totalBooked;
      categoryStatsMap[cat].sessions += row.sessionsHeld;
    });
    const categoryChartData = Object.values(categoryStatsMap).map(c => ({
      ...c,
      activeTotal: countScope === 'attended' ? c.attended : c.booked,
      avgPerActivity: c.sessions > 0 ? Number(((countScope === 'attended' ? c.attended : c.booked) / c.sessions).toFixed(1)) : 0
    }));

    // 3. Day-of-Week Pattern
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekdayMap = dayNames.map((name, idx) => ({ dayIndex: idx, name, attended: 0, booked: 0, count: 0 }));
    resolvedTimeframeRecords.forEach(r => {
      const d = parseLocalDate(r.sessionDate);
      if (!d) return;
      const bucket = weekdayMap[d.getDay()];
      bucket.booked++;
      if (r.attendedStatus === 'attended') bucket.attended++;
      bucket.count = countScope === 'attended' ? bucket.attended : bucket.booked;
    });
    const weekdayData = [...weekdayMap.slice(1), weekdayMap[0]].filter(d => d.booked > 0 || d.attended > 0);

    // 4. Time of Day & Food Similarities
    const timeBuckets: Record<string, { label: string; activities: number; participants: number }> = {
      Morning: { label: 'Morning (Before 12pm)', activities: 0, participants: 0 },
      Afternoon: { label: 'Afternoon (12pm–5pm)', activities: 0, participants: 0 },
      Evening: { label: 'Evening (5pm+)', activities: 0, participants: 0 },
      Flexible: { label: 'Flexible / Unspecified', activities: 0, participants: 0 }
    };
    const foodComparison = {
      withFood: { activities: 0, participants: 0 },
      withoutFood: { activities: 0, participants: 0 }
    };

    activityComparisonRows.forEach(row => {
      const metric = countScope === 'attended' ? row.attendedCount : row.totalBooked;
      const tb = getTimeOfDayBucket(row.time);
      timeBuckets[tb].activities++;
      timeBuckets[tb].participants += metric;

      if (row.includesFood) {
        foodComparison.withFood.activities++;
        foodComparison.withFood.participants += metric;
      } else {
        foodComparison.withoutFood.activities++;
        foodComparison.withoutFood.participants += metric;
      }
    });

    // Generate deterministic trend insights
    const insights: string[] = [];
    const sortedCats = [...categoryChartData].filter(c => c.activeTotal > 0).sort((a, b) => b.activeTotal - a.activeTotal);
    if (sortedCats.length > 0) {
      insights.push(`${sortedCats[0].label} activities lead engagement with ${sortedCats[0].activeTotal} ${countScope === 'attended' ? 'confirmed attendees' : 'registrations'} (${sortedCats[0].avgPerActivity} avg per session).`);
    }
    const sortedDays = [...weekdayData].sort((a, b) => b.count - a.count);
    if (sortedDays.length > 0) {
      insights.push(`${sortedDays[0].name} is your peak attendance day (${sortedDays[0].count} ${countScope === 'attended' ? 'attendees' : 'bookings'}).`);
    }
    if (foodComparison.withFood.activities > 0 && foodComparison.withoutFood.activities > 0) {
      const avgFood = (foodComparison.withFood.participants / foodComparison.withFood.activities).toFixed(1);
      const avgNoFood = (foodComparison.withoutFood.participants / foodComparison.withoutFood.activities).toFixed(1);
      insights.push(`Sessions including food average ${avgFood} attendees per activity vs ${avgNoFood} without food.`);
    }
    const zeroActivities = activityComparisonRows.filter(r => (countScope === 'attended' ? r.attendedCount : r.totalBooked) === 0);
    if (zeroActivities.length > 0) {
      insights.push(`${zeroActivities.length} ${zeroActivities.length === 1 ? 'activity has' : 'activities have'} zero ${countScope === 'attended' ? 'confirmed attendees' : 'bookings'} in this window (${zeroActivities.slice(0, 3).map(z => z.title).join(', ')}${zeroActivities.length > 3 ? '...' : ''}).`);
    }

    return {
      timelineData,
      categoryChartData,
      weekdayData,
      timeBuckets: Object.values(timeBuckets).filter(t => t.activities > 0),
      foodComparison,
      insights
    };
  }, [resolvedTimeframeRecords, activityComparisonRows, countScope]);

  // Searchable Attendee Roster
  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return scopedDemographicRecords.filter(r => {
      if (!q) return true;
      return (
        r.participantName.toLowerCase().includes(q) ||
        r.activityTitle.toLowerCase().includes(q) ||
        r.ethnicityRaw.toLowerCase().includes(q) ||
        r.gender.toLowerCase().includes(q)
      );
    });
  }, [scopedDemographicRecords, rosterSearch]);

  // CSV Export
  const handleExportCSV = () => {
    const summaryHeaders = ['Activity Title', 'Category', 'Age Range', 'Includes Food', 'Capacity', 'Sessions Held', 'Total Booked', 'Attended', 'Absent', 'Unmarked', 'Attendance Rate %', 'Capacity Fill %'];
    const summaryRows = activityComparisonRows.map(r => [
      `"${r.title.replace(/"/g, '""')}"`,
      r.category,
      `"${r.ageRange}"`,
      r.includesFood ? 'Yes' : 'No',
      r.capacity,
      r.sessionsHeld,
      r.totalBooked,
      r.attendedCount,
      r.absentCount,
      r.unmarkedCount,
      `${r.attendanceRate}%`,
      `${r.fillRate}%`
    ]);

    const attendeeHeaders = ['Participant Name', 'Activity', 'Session Date', 'Attendance Status', 'Age', 'Age Group', 'Gender', 'Ethnicity', 'Ethnicity Group', 'Role'];
    const attendeeRows = scopedDemographicRecords.map(r => [
      `"${r.participantName.replace(/"/g, '""')}"`,
      `"${r.activityTitle.replace(/"/g, '""')}"`,
      r.sessionDate,
      r.attendedStatus,
      r.age !== null ? r.age : 'Not Recorded',
      r.ageGroup,
      r.gender,
      `"${r.ethnicityRaw.replace(/"/g, '""')}"`,
      `"${r.ethnicityContinent}"`,
      r.personRole
    ]);

    const csvContent = [
      `Activity Session Statistical Review (${dateRangeInfo.label})`,
      '',
      'ACTIVITY PERFORMANCE COMPARISON',
      summaryHeaders.join(','),
      ...summaryRows.map(r => r.join(',')),
      '',
      'ATTENDEE DEMOGRAPHICS ROSTER',
      attendeeHeaders.join(','),
      ...attendeeRows.map(r => r.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `freeatlast_session_statistics_${timeframe}_${todayStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const wellAttendedActivities = activityComparisonRows.filter(r => r.performanceTier === 'well_attended');
  const lowOrUnattendedActivities = activityComparisonRows.filter(r => r.performanceTier !== 'well_attended').sort((a, b) => {
    const av = countScope === 'attended' ? a.attendedCount : a.totalBooked;
    const bv = countScope === 'attended' ? b.attendedCount : b.totalBooked;
    return av - bv;
  });

  const comparisonChartData = activityComparisonRows.slice(0, 14).map(r => ({
    id: r.id,
    name: r.title.length > 22 ? r.title.slice(0, 20) + '…' : r.title,
    fullTitle: r.title,
    Attended: r.attendedCount,
    Absent: r.absentCount,
    Unmarked: r.unmarkedCount,
    Capacity: r.capacity * r.sessionsHeld,
    fillRate: r.fillRate
  }));

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header & Toolbar */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-brand-orange uppercase tracking-wider brand-heading">
              Activity Session Analytics & Trends
            </p>
            <h2 className="text-2xl md:text-3xl font-bold text-brand-dark-blue brand-heading mt-0.5">
              Session Attendance & Demographic Review
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {dateRangeInfo.label} · Comparing {activityComparisonRows.length} activities
              {selectedActivityFilter !== 'all' && (
                <span> · Filtered to {activities.find(a => a.id === selectedActivityFilter)?.title || 'Selected Activity'}</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Count Scope Switcher */}
            <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/60">
              <button
                type="button"
                onClick={() => setCountScope('attended')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  countScope === 'attended'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Confirmed Attended ({kpiStats.totalAttended})
              </button>
              <button
                type="button"
                onClick={() => setCountScope('all_active')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  countScope === 'all_active'
                    ? 'bg-brand-dark-blue text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Registered ({kpiStats.totalBooked})
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2.5 bg-brand-orange text-white rounded-xl text-xs font-bold brand-heading uppercase tracking-wider hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Timeframe Selector Bar + Filters */}
        <div className="pt-5 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Timeframe Segmented Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-brand-orange" />
              Period:
            </span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {[
                { id: 'last_session', label: 'Last Session' },
                { id: 'week', label: 'Last Week' },
                { id: 'month', label: 'Last Month' },
                { id: 'custom', label: 'Defined Dates' },
                { id: 'all', label: 'All Time' }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTimeframe(t.id as TimeframeMode)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    timeframe === t.id
                      ? 'bg-white text-brand-dark-blue shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Date / Session / Category Controls */}
          <div className="flex flex-wrap items-center gap-3">
            {timeframe === 'last_session' && distinctSessionsList.length > 0 && (
              <select
                value={selectedLastSessionKey}
                onChange={e => setSelectedLastSessionKey(e.target.value)}
                className="px-3.5 py-2 bg-orange-50 border border-orange-200 rounded-xl text-xs font-bold text-brand-dark-blue outline-none focus:ring-2 focus:ring-brand-orange/30 max-w-xs"
              >
                <option value="latest_all">Latest Session Date ({formatDisplayDate(latestSessionDate)})</option>
                {distinctSessionsList.slice(0, 25).map(s => (
                  <option key={s.key} value={s.key}>
                    {formatDisplayDate(s.date)} — {s.title} ({s.attendedCount}/{s.count})
                  </option>
                ))}
              </select>
            )}

            {timeframe === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
                <label className="text-xs font-semibold text-slate-500 pl-2">From</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={e => setCustomStartDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-brand-dark-blue outline-none focus:border-brand-orange"
                />
                <label className="text-xs font-semibold text-slate-500">To</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={e => setCustomEndDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-brand-dark-blue outline-none focus:border-brand-orange"
                />
              </div>
            )}

            <select
              value={selectedCategory}
              onChange={e => {
                setSelectedCategory(e.target.value);
                setSelectedActivityFilter('all');
              }}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-brand-orange"
            >
              <option value="all">All Categories</option>
              <option value="youth">Youth</option>
              <option value="sports">Sports</option>
              <option value="community">Community</option>
              <option value="education">Education</option>
            </select>

            <select
              value={selectedActivityFilter}
              onChange={e => setSelectedActivityFilter(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-brand-orange max-w-[230px]"
            >
              <option value="all">All Activities ({activityComparisonRows.length})</option>
              {activityComparisonRows.map(a => (
                <option key={a.id} value={a.id}>
                  {a.title} ({countScope === 'attended' ? a.attendedCount : a.totalBooked})
                </option>
              ))}
            </select>

            {selectedActivityFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedActivityFilter('all')}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold text-brand-orange hover:bg-orange-50 rounded-xl transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Activity
              </button>
            )}
          </div>
        </div>

        {/* Helpful notice when viewing Confirmed Attended with unmarked registers */}
        {countScope === 'attended' && kpiStats.totalAttended === 0 && kpiStats.totalBooked > 0 && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-amber-900">
              There are <strong>{kpiStats.totalBooked}</strong> bookings in this timeframe, but attendance ticks haven&apos;t been marked yet. Switch to <strong>All Registered</strong> to review their ages, ethnicities, and genders.
            </p>
            <button
              type="button"
              onClick={() => setCountScope('all_active')}
              className="px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold whitespace-nowrap shrink-0 hover:bg-amber-700 transition-colors"
            >
              Show All Registered ({kpiStats.totalBooked})
            </button>
          </div>
        )}
      </div>

      {/* 1. COLORFUL KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-gradient-to-br from-[#2b337e] to-[#3b47a8] text-white p-6 rounded-3xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-100">
              {countScope === 'attended' ? 'Confirmed Attendees' : 'Total Participants'}
            </span>
            <Users className="w-5 h-5 text-sky-300" />
          </div>
          <div className="mt-4">
            <p className="text-4xl font-extrabold tabular-nums">{kpiStats.activeCount}</p>
            <p className="text-xs text-blue-100 mt-1.5 tabular-nums">
              {kpiStats.uniquePeopleCount} unique individuals · {kpiStats.totalBooked} booked
            </p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-6 rounded-3xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-50">Attendance Turnout Rate</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-100" />
          </div>
          <div className="mt-4">
            <p className="text-4xl font-extrabold tabular-nums">
              {kpiStats.attendanceRate !== null ? `${kpiStats.attendanceRate}%` : 'Pending'}
            </p>
            <p className="text-xs text-emerald-50 mt-1.5 tabular-nums">
              {kpiStats.totalAttended} attended · {kpiStats.totalAbsent} absent · {kpiStats.totalUnmarked} unmarked
            </p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#f47920] to-[#ea580c] text-white p-6 rounded-3xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-orange-50">Best Attended Activity</span>
            <TrendingUp className="w-5 h-5 text-amber-200" />
          </div>
          <div className="mt-4">
            <p className="text-lg font-extrabold leading-snug line-clamp-2">
              {kpiStats.topActivity ? kpiStats.topActivity.title : 'No activities'}
            </p>
            <p className="text-xs text-orange-50 mt-1.5 tabular-nums">
              {kpiStats.topActivity
                ? `${countScope === 'attended' ? kpiStats.topActivity.attendedCount : kpiStats.topActivity.totalBooked} attendees · ${kpiStats.topActivity.fillRate}% capacity`
                : 'Select another date range'}
            </p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-rose-500 to-pink-600 text-white p-6 rounded-3xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-50">Lowest / Unattended</span>
            <TrendingDown className="w-5 h-5 text-rose-200" />
          </div>
          <div className="mt-4">
            <p className="text-lg font-extrabold leading-snug line-clamp-2">
              {kpiStats.lowestActivity ? kpiStats.lowestActivity.title : 'None'}
            </p>
            <p className="text-xs text-rose-50 mt-1.5 tabular-nums">
              {kpiStats.lowActivityCount} {kpiStats.lowActivityCount === 1 ? 'activity' : 'activities'} with low or zero turnout
            </p>
          </div>
        </div>
      </div>

      {/* 2. ACTIVITY COMPARISON GRAPH: WELL-ATTENDED VS NOT ATTENDED */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-brand-dark-blue brand-heading flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-brand-orange" />
              Activity Turnout Comparison
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Side-by-side view of Attended, Absent, and Unmarked bookings across activities — click a bar or row below to inspect that activity&apos;s attendee demographics.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-slate-400" />
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
            >
              <option value="attended_desc">Highest Attended First</option>
              <option value="attended_asc">Lowest / Unattended First</option>
              <option value="rate_desc">Highest Attendance Rate %</option>
              <option value="booked_desc">Most Booked First</option>
            </select>
          </div>
        </div>

        {comparisonChartData.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            No activities found for the selected filters. Try choosing All Time or All Categories.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonChartData} margin={{ top: 10, right: 20, left: 0, bottom: 55 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  stroke="#64748b"
                  fontSize={11}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '14px', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.fullTitle || label}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 600 }} />
                <Bar
                  dataKey="Attended"
                  stackId="a"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                  className="cursor-pointer"
                  onClick={(data: any) => {
                    const id = data?.payload?.id || data?.id;
                    if (id) setSelectedActivityFilter(prev => (prev === id ? 'all' : id));
                  }}
                />
                <Bar
                  dataKey="Unmarked"
                  stackId="a"
                  fill="#f59e0b"
                  radius={[0, 0, 0, 0]}
                  className="cursor-pointer"
                  onClick={(data: any) => {
                    const id = data?.payload?.id || data?.id;
                    if (id) setSelectedActivityFilter(prev => (prev === id ? 'all' : id));
                  }}
                />
                <Bar
                  dataKey="Absent"
                  stackId="a"
                  fill="#f43f5e"
                  radius={[6, 6, 0, 0]}
                  className="cursor-pointer"
                  onClick={(data: any) => {
                    const id = data?.payload?.id || data?.id;
                    if (id) setSelectedActivityFilter(prev => (prev === id ? 'all' : id));
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Well Attended vs Needs Attention Comparison Lists */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
          {/* Well Attended Column */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Well-Attended Activities ({wellAttendedActivities.length})
              </h4>
              <span className="text-xs text-slate-400">60%+ capacity or 75%+ turnout</span>
            </div>

            {wellAttendedActivities.length === 0 ? (
              <div className="p-6 bg-slate-50 rounded-2xl text-xs text-slate-500 text-center">
                No activities reached the well-attended threshold in this timeframe yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {wellAttendedActivities.map(act => {
                  const activeNum = countScope === 'attended' ? act.attendedCount : act.totalBooked;
                  const isSelected = selectedActivityFilter === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setSelectedActivityFilter(isSelected ? 'all' : act.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-400 shadow-sm'
                          : 'bg-slate-50/70 border-slate-200/70 hover:bg-emerald-50/50 hover:border-emerald-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-brand-dark-blue truncate">{act.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 capitalize">
                          {act.category} · {act.ageRange} · {act.time} {act.includesFood ? '· Includes food' : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-sm font-extrabold text-emerald-700">{activeNum} attended</p>
                        <p className="text-xs text-slate-500">{act.fillRate}% fill · {act.attendanceRate}% rate</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Low / Not Attended Column */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-rose-700 flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                Low or Unattended Activities ({lowOrUnattendedActivities.length})
              </h4>
              <span className="text-xs text-slate-400">Spot patterns in under-attended sessions</span>
            </div>

            {lowOrUnattendedActivities.length === 0 ? (
              <div className="p-6 bg-emerald-50/60 rounded-2xl text-xs text-emerald-700 text-center">
                All activities in this timeframe are well attended!
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {lowOrUnattendedActivities.map(act => {
                  const activeNum = countScope === 'attended' ? act.attendedCount : act.totalBooked;
                  const isSelected = selectedActivityFilter === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setSelectedActivityFilter(isSelected ? 'all' : act.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'bg-rose-50 border-rose-400 shadow-sm'
                          : 'bg-slate-50/70 border-slate-200/70 hover:bg-rose-50/50 hover:border-rose-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-brand-dark-blue truncate">{act.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 capitalize">
                          {act.category} · {act.ageRange} · {act.time} {act.includesFood ? '· Includes food' : '· No food'}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className={`text-sm font-extrabold ${activeNum === 0 ? 'text-rose-600' : 'text-amber-700'}`}>
                          {activeNum === 0 ? '0 attendees' : `${activeNum} attended`}
                        </p>
                        <p className="text-xs text-slate-500">
                          {act.totalBooked} booked · {act.absentCount} absent
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. ATTENDEE DEMOGRAPHICS: AGES, ETHNICITIES, GENDERS */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <div>
            <h3 className="text-xl font-bold text-brand-dark-blue brand-heading">
              Attendee Demographics Breakdown
              {selectedActivityFilter !== 'all' && (
                <span className="text-brand-orange"> · {activities.find(a => a.id === selectedActivityFilter)?.title || 'Filtered Activity'}</span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Showing ages, ethnicities, and genders for {demographicBreakdowns.total} {countScope === 'attended' ? 'confirmed attendees' : 'registered participants'}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* PANEL A: AGES */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-brand-dark-blue brand-heading">Age Distribution</h4>
                <span className="text-xs font-bold text-brand-orange tabular-nums">
                  Avg {demographicBreakdowns.avgAge} yrs
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {demographicBreakdowns.minAge !== null
                  ? `Ages ${demographicBreakdowns.minAge}–${demographicBreakdowns.maxAge} · ${demographicBreakdowns.youthCount} under 18 · ${demographicBreakdowns.adultCount} adults`
                  : 'Waiting for age records in selected window'}
              </p>
            </div>

            <div className="h-60 w-full">
              {demographicBreakdowns.total === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No attendees in this selection</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={demographicBreakdowns.ageChartData} margin={{ top: 10, right: 10, left: -15, bottom: 25 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="name" fontSize={10} stroke="#64748b" interval={0} angle={-25} textAnchor="end" />
                    <YAxis fontSize={10} stroke="#64748b" allowDecimals={false} />
                    <Tooltip formatter={(val: any, _name: any, item: any) => [`${val} (${item.payload.percentage}%)`, item.payload.label]} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {demographicBreakdowns.ageChartData.map((entry, idx) => (
                        <Cell key={`age-cell-${idx}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center tabular-nums">
              <div className="p-2 bg-orange-50/70 rounded-xl">
                <span className="text-[11px] text-orange-800 block">Under 12</span>
                <span className="text-sm font-extrabold text-brand-orange">
                  {demographicBreakdowns.ageChartData.filter(d => ['0-4 yrs', '5-8 yrs', '9-11 yrs'].includes(d.name)).reduce((s, d) => s + d.count, 0)}
                </span>
              </div>
              <div className="p-2 bg-sky-50/70 rounded-xl">
                <span className="text-[11px] text-sky-800 block">Teens 12-17</span>
                <span className="text-sm font-extrabold text-sky-700">
                  {demographicBreakdowns.ageChartData.filter(d => ['12-14 yrs', '15-17 yrs'].includes(d.name)).reduce((s, d) => s + d.count, 0)}
                </span>
              </div>
              <div className="p-2 bg-indigo-50/70 rounded-xl">
                <span className="text-[11px] text-indigo-800 block">Adults 18+</span>
                <span className="text-sm font-extrabold text-brand-dark-blue">
                  {demographicBreakdowns.adultCount}
                </span>
              </div>
            </div>
          </div>

          {/* PANEL B: ETHNICITIES */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-base font-bold text-brand-dark-blue brand-heading">Ethnicities</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {ethnicityMode === 'continental' ? 'Grouped heritage streams' : 'Exact recorded ethnicities'}
                </p>
              </div>
              <div className="flex p-0.5 bg-slate-100 rounded-lg text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setEthnicityMode('continental')}
                  className={`px-2 py-1 rounded-md transition-colors ${ethnicityMode === 'continental' ? 'bg-white text-brand-dark-blue shadow-sm' : 'text-slate-500'}`}
                >
                  Grouped
                </button>
                <button
                  type="button"
                  onClick={() => setEthnicityMode('specific')}
                  className={`px-2 py-1 rounded-md transition-colors ${ethnicityMode === 'specific' ? 'bg-white text-brand-dark-blue shadow-sm' : 'text-slate-500'}`}
                >
                  Specific
                </button>
              </div>
            </div>

            {(() => {
              const ethData = ethnicityMode === 'continental'
                ? demographicBreakdowns.continentalEthnicityData
                : demographicBreakdowns.specificEthnicityData.slice(0, 8);

              return (
                <>
                  <div className="h-48 w-full relative">
                    {ethData.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">No attendees in this selection</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={ethData}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={72}
                            paddingAngle={3}
                          >
                            {ethData.map((entry, idx) => (
                              <Cell key={`eth-cell-${idx}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(val: any, name: any, item: any) => [`${val} (${item.payload.percentage}%)`, name]} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-36 overflow-y-auto pt-2 border-t border-slate-100">
                    {ethData.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs tabular-nums">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-slate-700 font-medium truncate">{item.name}</span>
                        </div>
                        <span className="font-bold text-brand-dark-blue shrink-0 ml-2">
                          {item.count} <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>

          {/* PANEL C: GENDERS */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-brand-dark-blue brand-heading">Gender Breakdown</h4>
                <span className="text-xs font-bold text-slate-500 tabular-nums">
                  {demographicBreakdowns.recordedGenderCount}/{demographicBreakdowns.total} recorded
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution across attendees in selected sessions
              </p>
            </div>

            <div className="h-48 w-full">
              {demographicBreakdowns.genderData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No attendees in this selection</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={demographicBreakdowns.genderData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {demographicBreakdowns.genderData.map((entry, idx) => (
                        <Cell key={`gen-cell-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: any, name: any, item: any) => [`${val} (${item.payload.percentage}%)`, name]} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              {demographicBreakdowns.genderData.map((g, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
                      <span className="font-semibold text-slate-700">{g.name}</span>
                    </div>
                    <span className="font-bold text-brand-dark-blue">
                      {g.count} <span className="text-slate-400 font-normal">({g.percentage}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(g.percentage, 3)}%`, backgroundColor: g.color }} />
                  </div>
                </div>
              ))}
              {demographicBreakdowns.recordedGenderCount < demographicBreakdowns.total && (
                <p className="text-[11px] text-slate-400 pt-1">
                  Tip: Older member accounts without a saved gender show as &ldquo;Not Recorded&rdquo; until updated in their profile.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. TRENDS & SIMILARITIES ANALYSIS */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
        <div>
          <h3 className="text-xl font-bold text-brand-dark-blue brand-heading flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-brand-green" />
            Trends, Patterns & Similarities
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Compare attendance trajectories over time, categories, days of the week, and session features to spot what drives turnout.
          </p>
        </div>

        {/* Automated Trend Highlights */}
        {trendsAnalysis.insights.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {trendsAnalysis.insights.map((insight, idx) => (
              <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" />
                <p className="text-xs text-slate-700 leading-relaxed">{insight}</p>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Attendance Over Time Area Chart */}
          <div className="lg:col-span-7 bg-slate-50/60 p-5 rounded-2xl border border-slate-100 space-y-3">
            <h4 className="text-sm font-bold text-brand-dark-blue">Attendance Over Session Dates</h4>
            <div className="h-64 w-full">
              {trendsAnalysis.timelineData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No dated sessions in this range</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendsAnalysis.timelineData} margin={{ top: 10, right: 15, left: -15, bottom: 10 }}>
                    <defs>
                      <linearGradient id="attendedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="bookedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2b337e" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#2b337e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="displayDate" fontSize={10} stroke="#64748b" />
                    <YAxis fontSize={10} stroke="#64748b" allowDecimals={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 600 }} />
                    <Area type="monotone" dataKey="total" name="Total Registered" stroke="#2b337e" fill="url(#bookedGrad)" strokeWidth={2} />
                    <Area type="monotone" dataKey="attended" name="Confirmed Attended" stroke="#10b981" fill="url(#attendedGrad)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Category Comparison Bar Chart */}
          <div className="lg:col-span-5 bg-slate-50/60 p-5 rounded-2xl border border-slate-100 space-y-3">
            <h4 className="text-sm font-bold text-brand-dark-blue">Comparison by Category</h4>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendsAnalysis.categoryChartData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" fontSize={10} stroke="#64748b" allowDecimals={false} />
                  <YAxis dataKey="label" type="category" fontSize={11} stroke="#475569" width={85} />
                  <Tooltip formatter={(val: any, _n: any, item: any) => [`${val} participants (${item.payload.avgPerActivity}/session)`, item.payload.label]} />
                  <Bar dataKey="activeTotal" name="Participants" radius={[0, 8, 8, 0]}>
                    {trendsAnalysis.categoryChartData.map((entry, idx) => (
                      <Cell key={`cat-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Similarity Factors: Weekday, Time of Day, Food */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          {/* Weekday Breakdown */}
          <div className="p-5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-brand-orange" />
              Turnout by Day of Week
            </h4>
            {trendsAnalysis.weekdayData.length === 0 ? (
              <p className="text-xs text-slate-400">No session days recorded</p>
            ) : (
              <div className="space-y-2 tabular-nums">
                {trendsAnalysis.weekdayData.map(d => {
                  const maxDay = Math.max(...trendsAnalysis.weekdayData.map(x => x.count), 1);
                  const pct = Math.round((d.count / maxDay) * 100);
                  return (
                    <div key={d.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">{d.name}</span>
                        <span className="font-bold text-brand-dark-blue">{d.count}</span>
                      </div>
                      <div className="h-2 bg-slate-200/70 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-orange rounded-full" style={{ width: `${Math.max(pct, 4)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Time of Day */}
          <div className="p-5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              Turnout by Time of Day
            </h4>
            {trendsAnalysis.timeBuckets.length === 0 ? (
              <p className="text-xs text-slate-400">No time slots available</p>
            ) : (
              <div className="space-y-2.5 tabular-nums">
                {trendsAnalysis.timeBuckets.map(t => (
                  <div key={t.label} className="p-3 bg-white rounded-xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-brand-dark-blue">{t.label}</p>
                      <p className="text-[11px] text-slate-400">{t.activities} {t.activities === 1 ? 'activity' : 'activities'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-sky-700">{t.participants}</p>
                      <p className="text-[10px] text-slate-400">avg {(t.participants / Math.max(1, t.activities)).toFixed(1)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Food Inclusion Similarity */}
          <div className="p-5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-emerald-600" />
              Food Provided vs Activity-Only
            </h4>
            <div className="space-y-2.5 tabular-nums">
              <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-100 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-emerald-900">Includes Food / Meal</p>
                  <p className="text-[11px] text-emerald-700">{trendsAnalysis.foodComparison.withFood.activities} activities</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-extrabold text-emerald-700">{trendsAnalysis.foodComparison.withFood.participants}</p>
                  <p className="text-[10px] text-emerald-600">
                    avg {(trendsAnalysis.foodComparison.withFood.participants / Math.max(1, trendsAnalysis.foodComparison.withFood.activities)).toFixed(1)}
                  </p>
                </div>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200/70 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-700">No Food Specified</p>
                  <p className="text-[11px] text-slate-400">{trendsAnalysis.foodComparison.withoutFood.activities} activities</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-extrabold text-slate-700">{trendsAnalysis.foodComparison.withoutFood.participants}</p>
                  <p className="text-[10px] text-slate-400">
                    avg {(trendsAnalysis.foodComparison.withoutFood.participants / Math.max(1, trendsAnalysis.foodComparison.withoutFood.activities)).toFixed(1)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. FULL ACTIVITY PERFORMANCE TABLE */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-brand-dark-blue brand-heading">Activity Comparison Table</h3>
            <p className="text-xs text-slate-500">Click any row to inspect the age, ethnicity, and gender breakdown for that activity.</p>
          </div>
          {selectedActivityFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedActivityFilter('all')}
              className="text-xs font-bold text-brand-orange hover:underline self-start sm:self-center"
            >
              Show All Activities
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="px-6 py-3.5">Activity</th>
                <th className="px-4 py-3.5">Category & Time</th>
                <th className="px-4 py-3.5 text-right">Booked</th>
                <th className="px-4 py-3.5 text-right">Attended</th>
                <th className="px-4 py-3.5 text-right">Absent</th>
                <th className="px-4 py-3.5 text-right">Fill Rate</th>
                <th className="px-6 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs tabular-nums">
              {activityComparisonRows.map(row => {
                const isSelected = selectedActivityFilter === row.id;
                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedActivityFilter(isSelected ? 'all' : row.id)}
                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-orange-50/70' : 'hover:bg-slate-50/80'}`}
                  >
                    <td className="px-6 py-3.5 font-bold text-brand-dark-blue">
                      <div className="flex items-center gap-2">
                        <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isSelected ? 'rotate-90 text-brand-orange' : 'text-slate-300'}`} />
                        <span>{row.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 capitalize">
                      {row.category} · {row.time}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-700">{row.totalBooked}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-emerald-600">{row.attendedCount}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-rose-500">{row.absentCount}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-brand-dark-blue">{row.fillRate}%</td>
                    <td className="px-6 py-3.5 font-semibold">
                      {row.performanceTier === 'well_attended' && (
                        <span className="text-emerald-700">Well Attended</span>
                      )}
                      {row.performanceTier === 'moderate' && (
                        <span className="text-amber-700">Moderate</span>
                      )}
                      {row.performanceTier === 'low_or_none' && (
                        <span className="text-rose-600">
                          {row.attendedCount === 0 && row.totalBooked === 0 ? 'Unattended (0)' : 'Low Turnout'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. ATTENDEE ROSTER (INDIVIDUAL AGES, ETHNICITIES, GENDERS) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-brand-dark-blue brand-heading">
              Attendee Demographic Roster ({filteredRoster.length})
            </h3>
            <p className="text-xs text-slate-500">
              Individual participant details matched from member & household profiles for the selected window.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rosterSearch}
              onChange={e => setRosterSearch(e.target.value)}
              placeholder="Search name, activity, ethnicity, gender..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:bg-white focus:border-brand-orange"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200/70 z-10">
              <tr className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="px-6 py-3">Participant</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Session Date</th>
                <th className="px-4 py-3 text-right">Age</th>
                <th className="px-4 py-3">Gender</th>
                <th className="px-4 py-3">Ethnicity</th>
                <th className="px-6 py-3">Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs tabular-nums">
              {filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    No matching attendee records in this timeframe.
                  </td>
                </tr>
              ) : (
                filteredRoster.slice(0, 150).map((r, idx) => (
                  <tr key={r.booking.id || idx} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-bold text-brand-dark-blue">
                      {r.participantName}
                      <span className="block text-[11px] font-normal text-slate-400">{r.personRole}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">{r.activityTitle}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDisplayDate(r.sessionDate)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      {r.age !== null ? `${r.age}y` : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.gender}</td>
                    <td className="px-4 py-3 text-slate-700">
                      <span>{r.ethnicityRaw}</span>
                      {r.ethnicityRaw !== 'Not Recorded' && (
                        <span className="block text-[11px] text-slate-400">{r.ethnicityContinent}</span>
                      )}
                    </td>
                    <td className="px-6 py-3 font-semibold">
                      {r.attendedStatus === 'attended' && <span className="text-emerald-600">Attended</span>}
                      {r.attendedStatus === 'absent' && <span className="text-rose-600">Absent</span>}
                      {r.attendedStatus === 'unmarked' && <span className="text-amber-600">Registered</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
