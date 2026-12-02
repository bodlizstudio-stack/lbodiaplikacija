import React from 'react';
import { DailyHabitRecord, HabitCategory, HabitPriority, LanguageCode } from '../types';
import { Icon, IconName, cx, habitDisplayTitle } from '../ui';

export const HABIT_CATEGORIES: { value: HabitCategory; sl: string; en: string; icon: IconName }[] = [
  { value: 'fitness', sl: 'Fitnes', en: 'Fitness', icon: 'dumbbell' },
  { value: 'nutrition', sl: 'Prehrana', en: 'Nutrition', icon: 'utensils' },
  { value: 'faith', sl: 'Vera', en: 'Faith', icon: 'book-open' },
  { value: 'mindset', sl: 'Misli', en: 'Mindset', icon: 'brain' },
  { value: 'study', sl: 'Študij', en: 'Study', icon: 'graduation-cap' },
  { value: 'work', sl: 'Delo', en: 'Work', icon: 'briefcase' },
  { value: 'recovery', sl: 'Počitek', en: 'Recovery', icon: 'bed-double' },
  { value: 'discipline', sl: 'Disciplina', en: 'Discipline', icon: 'shield' },
];

export const HABIT_PRIORITIES: { value: HabitPriority; sl: string; en: string }[] = [
  { value: 'critical', sl: 'Ključna', en: 'Critical' },
  { value: 'high', sl: 'Visoka', en: 'High' },
  { value: 'medium', sl: 'Srednja', en: 'Medium' },
  { value: 'low', sl: 'Nizka', en: 'Low' },
];

export function categoryMeta(c: HabitCategory) {
  return HABIT_CATEGORIES.find((x) => x.value === c) || HABIT_CATEGORIES[7];
}

export function isGymRecord(rec: DailyHabitRecord): boolean {
  const t = rec.habitTitleSnapshot.toLowerCase();
  return rec.habitId === 'habit-gym' || rec.habitCategorySnapshot === 'fitness' || t.includes('gym') || t.includes('fitnes');
}

export function isRestRecord(rec: DailyHabitRecord): boolean {
  return Boolean(rec.isRestDay || rec.notes === 'GYM_REST_DAY');
}

interface Props {
  record: DailyHabitRecord;
  lang: LanguageCode;
  onToggle: () => void;
  /** Weekly rest-day support for the gym habit. */
  rest?: { used: number; onToggle: () => void };
  showCategory?: boolean;
}

/** One checkable habit for a given day. The whole row is a single button. */
export function HabitCheckRow({ record, lang, onToggle, rest, showCategory = true }: Props) {
  const L = (sl: string, en: string) => (lang === 'en' ? en : sl);
  const title = habitDisplayTitle(record.habitTitleSnapshot, lang);
  const isRest = isRestRecord(record);
  const cat = categoryMeta(record.habitCategorySnapshot);
  const done = record.completed;

  return (
    <div className="group flex items-center gap-1 pr-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={onToggle}
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-fast hover:bg-surface-2/70"
      >
        <span
          aria-hidden="true"
          className={cx(
            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,transform] duration-base ease-out',
            done
              ? isRest
                ? 'scale-100 border-transparent bg-info text-white'
                : 'scale-100 border-transparent bg-accent text-accent-fg'
              : 'border-line-strong group-hover:border-fg-3'
          )}
        >
          {done ? <Icon name={isRest ? 'moon' : 'check'} size={12} strokeWidth={3} /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cx(
              'block truncate text-sm transition-colors duration-fast',
              done ? 'text-fg-3 line-through decoration-fg-3/50' : 'font-medium text-fg'
            )}
          >
            {title}
          </span>
          {isRest ? (
            <span className="block text-xs text-info">
              {L('Dan počitka', 'Rest day')}
              {rest ? ` · ${rest.used}/2 ${L('ta teden', 'this week')}` : ''}
            </span>
          ) : showCategory ? (
            <span className="flex items-center gap-1 text-xs text-fg-3">
              <Icon name={cat.icon} size={12} />
              {L(cat.sl, cat.en)}
              {record.targetValueSnapshot ? ` · ${record.targetValueSnapshot} ${record.unitSnapshot || ''}` : ''}
            </span>
          ) : null}
        </span>
      </button>
      {rest && (!done || isRest) ? (
        <button
          type="button"
          onClick={rest.onToggle}
          className={cx(
            'flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors duration-fast',
            isRest ? 'text-info hover:bg-info-soft' : 'text-fg-3 hover:bg-surface-2 hover:text-fg'
          )}
          aria-pressed={isRest}
          title={L('Največ 2 dneva počitka na teden', 'Max 2 rest days per week')}
        >
          <Icon name="bed-double" size={14} />
          <span className="hidden sm:inline">{isRest ? L('Prekliči počitek', 'Undo rest') : L('Počitek', 'Rest')}</span>
          <span className="sr-only sm:hidden">{isRest ? L('Prekliči počitek', 'Undo rest') : L('Označi počitek', 'Mark rest day')}</span>
        </button>
      ) : null}
    </div>
  );
}
