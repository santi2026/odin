import {validStoredValue} from './account-data.js';

const ALARMS = 'odin-alarms-v1';
const COUNTDOWNS = 'odin-countdowns-v1';
const TIMER = 'odin-timer-v1';
const FOCUS = 'odin-focus-v1';
const CALCULATOR = 'odin-calculator-v1';
const SIZE = 'odin-calculator-floating-size';

function omit(value, ...keys) {
  return Object.fromEntries(Object.entries(value ?? {}).filter(([key]) => !keys.includes(key)));
}

function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
}

function validTree(value, depth = 0) {
  if (depth > 40) return false;
  if (Array.isArray(value)) return value.every(item => validTree(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.entries(value).every(([key, item]) =>
      !['__proto__', 'constructor', 'prototype'].includes(key) && validTree(item, depth + 1));
  }
  return typeof value !== 'number' || Number.isFinite(value);
}

const record = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const rows = (items, valid) => Array.isArray(items) && items.every(item => record(item) && valid(item));
const safeId = value => typeof value === 'string' && /^[a-z\d_.:+-]{1,160}$/i.test(value);
const time = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const duration = value => Number.isSafeInteger(value) && value >= 1_000 && value <= 359_999_000;
const defaultsForTimer = {soundEnabled: true, soundChoice: 'bell'};

function validShape(key, value) {
  switch (key) {
    case ALARMS:
      return rows(value.alarms, alarm => safeId(alarm.id) && time(alarm.time) &&
        Array.isArray(alarm.days) && alarm.days.every(day => Number.isInteger(day) && day >= 0 && day <= 6));
    case COUNTDOWNS:
      return rows(value.personal, item => safeId(item.id) && time(item.time) &&
        ['birthday', 'saint', 'anniversary', 'reminder'].includes(item.category));
    case 'odin-calendar-v1':
      return (!Object.hasOwn(value, 'vacations') || rows(value.vacations, item => safeId(item.id) &&
        date(item.start) && date(item.end) && typeof item.name === 'string')) &&
        (!Object.hasOwn(value, 'colors') || record(value.colors) &&
          Object.values(value.colors).every(color => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)));
    case 'odin-shared-expenses-v1':
      return rows(value.groups, group => safeId(group.id) && typeof group.name === 'string' &&
        Array.isArray(group.members) && Array.isArray(group.families) && Array.isArray(group.expenses));
    case CALCULATOR:
      return !Object.hasOwn(value, 'history') || rows(value.history, item =>
        typeof item.expression === 'string' && Number.isFinite(item.result));
    case 'odin-appearance-v1':
      return ['auto', 'light', 'dark'].includes(value.mode);
    default:
      return true;
  }
}

// Compare only information which belongs to the account, excluding device activity.
export function sharedValue(key, raw) {
  if (!validStoredValue(key, raw)) throw new Error('El apartado supera el tamaño admitido o tiene un formato incompatible.');
  if (raw === null || key === SIZE) return raw;
  const value = JSON.parse(raw);
  if (!validTree(value) || !validShape(key, value)) throw new Error('El apartado tiene datos incompatibles.');
  switch (key) {
    case ALARMS:
      value.alarms = value.alarms.map(alarm => omit(alarm, 'enabled', 'nextAt', 'notifiedAt'));
      break;
    case COUNTDOWNS:
      value.personal = value.personal.map(item => omit(item, 'notifiedOccurrence'));
      value.settings = omit(value.settings, 'soundEnabled');
      delete value.notifiedDefaults;
      if (!value.personal.length && !Object.keys(value.defaults ?? {}).length &&
          Object.keys(value.settings).every(key => key === 'soundChoice' && value.settings[key] === 'bell') &&
          Object.keys(value).every(key => ['personal', 'defaults', 'settings', 'schemaVersion'].includes(key))) return null;
      break;
    case TIMER: {
      const preferred = Object.hasOwn(value, 'preferredDuration') ? value.preferredDuration : value.timer?.duration;
      const settings = record(value.settings) ? value.settings : {};
      if ((!duration(preferred) || preferred === 1_500_000) &&
          Object.entries(settings).every(([key, setting]) => defaultsForTimer[key] === setting)) return null;
      if (!duration(preferred) && !Object.keys(settings).length) return null;
      return JSON.stringify(sorted({settings, ...(duration(preferred) ? {preferredDuration: preferred} : {})}));
    }
    case FOCUS:
      delete value.session;
      if (!Object.keys(value).length) return null;
      break;
    case CALCULATOR:
      for (const field of ['expression', 'result', 'answer', 'concept', 'editingId', 'updatedAt']) delete value[field];
      if (!Object.keys(value).length) return null;
      break;
  }
  return JSON.stringify(sorted(value));
}

export function deviceValue(key, incoming, current) {
  if (key === SIZE) return incoming;
  let previous;
  try { previous = JSON.parse(current) ?? {}; } catch { previous = {}; }
  if (incoming === null) {
    // Deleting an account preference must not stop a running local clock.
    const empty = key === TIMER ? {stopwatch: previous.stopwatch, timer: previous.timer} :
      key === FOCUS ? {session: previous.session} :
      key === CALCULATOR ? omit(previous, 'history', 'historyVisible', 'memory') : null;
    if (!empty || !Object.values(empty).some(Boolean)) return null;
    if (key === TIMER) {
      // Keep duration for the local timer to finish, without publishing it as a new setting.
      return JSON.stringify({...empty, preferredDuration: null});
    }
    return JSON.stringify(empty);
  }
  if (![ALARMS, COUNTDOWNS, TIMER, FOCUS, CALCULATOR].includes(key)) return incoming;
  const value = JSON.parse(incoming);
  if (key === ALARMS) {
    const alarms = Array.isArray(previous.alarms) ? previous.alarms : [];
    value.alarms = value.alarms.map(alarm => {
      const local = alarms.find(item => item.id === alarm.id && item.time === alarm.time &&
        JSON.stringify(item.days) === JSON.stringify(alarm.days));
      return {...alarm, enabled: local?.enabled === true, nextAt: local?.nextAt ?? 0, notifiedAt: local?.notifiedAt ?? 0};
    });
  } else if (key === COUNTDOWNS) {
    const personal = Array.isArray(previous.personal) ? previous.personal : [];
    value.notifiedDefaults = previous.notifiedDefaults ?? {};
    value.settings = {...value.settings, soundEnabled: previous.settings?.soundEnabled === true};
    value.personal = value.personal.map(item => ({...item, notifiedOccurrence: personal.find(local =>
      local.id === item.id && local.month === item.month && local.day === item.day && local.year === item.year && local.time === item.time)?.notifiedOccurrence ?? ''}));
  } else if (key === TIMER) {
    value.stopwatch = previous.stopwatch;
    const preferred = value.preferredDuration;
    const timer = previous.timer;
    if (timer?.running || (timer && timer.remaining < timer.duration)) value.timer = timer;
    else if (duration(preferred)) value.timer = {duration: preferred, remaining: preferred};
    else value.timer = timer;
  } else if (key === FOCUS) {
    value.session = previous.session;
  } else if (key === CALCULATOR) {
    for (const field of ['expression', 'result', 'answer', 'concept', 'editingId', 'updatedAt']) value[field] = previous[field];
  }
  return JSON.stringify(value);
}
