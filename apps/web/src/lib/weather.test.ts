import { afterEach, describe, expect, it } from 'vitest';
import { messagesFor } from './i18n/messages';
import { setLocale } from './i18n/locale';
import {
  adviceNotes,
  dayIcon,
  dayNote,
  dayOption,
  forecastLabel,
  forecastReaches,
  forecastText,
  readForecast,
  backupNotes,
  boardNote,
  daySoon,
  dayUnknown,
  orderAdvice,
  rainyDay,
  weatherFor,
  weatherAdvice,
  forecastPlace,
  weatherText,
  type DayWeather,
  type Weather,
} from './weather';

const rain: Weather = {
  date: '2026-11-16T00:00:00.000Z',
  temperature: 14,
  condition: 'RAIN',
  until: '15:00',
  next: 'CLEAR',
  sunrise: '07:20',
  sunset: '17:20',
};

describe('weatherText', () => {
  afterEach(() => setLocale('en'));

  it('says the weather now, and until when', () => {
    expect(weatherText(rain, '2026-11-16', '09:20', 'day')).toBe('14° · Rain until 15:00');
    expect(weatherText({ ...rain, until: null }, '2026-11-16', '09:20', 'day')).toBe('14° · Rain');
  });

  it("isn't sunny at night, unless it is a forecast for the day", () => {
    const clear: Weather = { ...rain, condition: 'CLEAR', until: null };
    expect(weatherText(clear, '2026-11-16', '09:20', 'night')).toBe('14° · Clear');
    expect(weatherText(clear, '2026-11-12', '09:20', 'night')).toBe(
      'Mon, Nov 16: high 14° · Sunny',
    );
  });

  it('says what comes next when that is the news', () => {
    const at = (w: Partial<Weather>) =>
      weatherText({ ...rain, ...w }, '2026-11-16', '09:20', 'day');
    expect(at({ condition: 'CLEAR', next: 'RAIN' })).toBe('14° · Sunny, rain from 15:00');
    expect(at({ next: 'STORM' })).toBe('14° · Rain, storms from 15:00');
    expect(at({ condition: 'CLOUDY' })).toBe('14° · Cloudy, sunny from 15:00');
    expect(at({ condition: 'CLOUDY', until: '19:00' })).toBe('14° · Cloudy, clear from 19:00');
    setLocale('he');
    expect(at({ condition: 'CLEAR', next: 'RAIN' })).toBe('14° · שמשי, גשם מ-15:00');
  });

  it('drops a time that has passed', () => {
    expect(weatherText(rain, '2026-11-16', '15:00', 'day')).toBe('14° · Rain');
  });

  it('keeps the minus in front of the number, in Hebrew too', () => {
    const cold: Weather = { ...rain, condition: 'SNOW', temperature: -3, until: null };
    expect(weatherText(cold, '2026-11-16', '09:20', 'day')).toBe('\u2066−3°\u2069 · Snow');
    setLocale('he');
    expect(weatherText(cold, '2026-11-16', '09:20', 'day')).toBe('\u2066−3°\u2069 · שלג');
  });

  it('speaks Hebrew', () => {
    setLocale('he');
    expect(weatherText(rain, '2026-11-16', '09:20', 'day')).toBe('14° · גשם עד 15:00');
  });
});

describe('the forecast of a day', () => {
  afterEach(() => setLocale('en'));
  const wet: DayWeather = {
    date: '2026-11-16T00:00:00.000Z',
    low: 12,
    high: 16,
    condition: 'RAIN',
    from: '09:00',
    until: '14:00',
    atTimes: false,
    withRain: false,
    sunrise: '07:20',
    sunset: '17:20',
  };
  const before = { today: '2026-11-15', time: '20:00' };
  const at = (time: string) => ({ today: '2026-11-16', time });
  /** Without the isolates that keep numbers in order. */
  const read = (f: Partial<DayWeather>, now = before) => {
    const { when, degrees } = forecastText({ ...wet, ...f }, now);
    return `${when} · ${degrees}`.replace(/[\u2066\u2069]/g, '');
  };

  const label = (f: DayWeather) =>
    forecastLabel(
      f.date,
      readForecast(
        [f],
        { startDate: '2026-11-16', endDate: '2026-11-16', destination: 'Lisbon' },
        before,
        false,
      ),
    );

  it('says what to expect and when, with the low and the high', () => {
    expect(read({})).toBe('Rain 09:00–14:00 · 12–16°');
    expect(read({ from: null })).toBe('Rain until 14:00 · 12–16°');
    expect(read({ until: null })).toBe('Rain from 09:00 · 12–16°');
    expect(read({ condition: 'CLEAR', from: null, until: null })).toBe('Sunny · 12–16°');
    setLocale('he');
    expect(read({})).toBe('גשם 09:00–14:00 · 12–16°');
    expect(read({ until: null })).toBe('גשם מ-09:00 · 12–16°');
  });

  it('keeps the low first in Hebrew, and a minus on its number', () => {
    setLocale('he');
    expect(forecastText(wet, before).degrees).toBe('\u206612–16°\u2069');
    expect(read({ low: -3, high: 2 })).toContain('−3° עד 2°');
    setLocale('en');
    expect(read({ low: -3, high: 2 })).toContain('−3° to 2°');
    expect(read({ low: -3, high: -3 })).toMatch(/ · −3°$/);
  });

  it('today drops a time that has passed', () => {
    expect(read({}, at('09:20'))).toBe('Rain until 14:00 · 12–16°');
    expect(read({}, at('14:00'))).toBe('Rain · 12–16°');
  });

  it("isn't sunny after dark today", () => {
    const clear = { ...wet, condition: 'CLEAR' as const, from: null, until: null };
    expect(read(clear, at('21:00'))).toBe('Clear · 12–16°');
    expect(dayIcon(clear, at('21:00')).night).toBe(true);
    expect(dayIcon(clear, before).night).toBe(false);
    // before dawn the sunny day is still ahead
    expect(read(clear, at('05:00'))).toBe('Sunny · 12–16°');
    expect(label(clear)).toBe('Sunny, high 16°');
  });

  it('names rain beside worse weather, and weather that comes and goes', () => {
    expect(read({ condition: 'STORM', withRain: true })).toBe(
      'Rain and storms 09:00–14:00 · 12–16°',
    );
    expect(read({ from: null, until: null, atTimes: true })).toBe('Rain at times · 12–16°');
    expect(label({ ...wet, condition: 'SNOW', withRain: true })).toBe(
      'Rain and snow \u206609:00–14:00\u2069, high 16°',
    );
    setLocale('he');
    expect(read({ from: null, until: null, atTimes: true })).toBe('גשם לסירוגין · 12–16°');
  });

  it('draws rain for a part of the day apart from a wet day', () => {
    const showers = (f: Partial<DayWeather>, now = before) =>
      dayIcon({ ...wet, ...f }, now).showers;
    expect(showers({})).toBe(true);
    // no sun while it rains, but once it is a while off
    expect(showers({ from: null, until: '12:00' }, at('09:20'))).toBe(false);
    expect(showers({ from: null, until: '12:00' }, at('06:30'))).toBe(true);
    expect(showers({ from: null, until: null, atTimes: true }, at('09:20'))).toBe(true);
    expect(showers({ from: null, until: null, atTimes: true })).toBe(true);
    expect(showers({ from: null, until: null })).toBe(false);
    expect(showers({ from: '08:00', until: '20:00' })).toBe(false);
    expect(showers({ condition: 'STORM' })).toBe(false);
    // today, of what's left
    expect(showers({ from: '15:00', until: '17:00' }, at('14:00'))).toBe(true);
    expect(showers({ from: '15:00', until: '21:00' }, at('14:00'))).toBe(false);
    // no sun after dark
    expect(showers({ from: '20:00', until: null }, at('19:00'))).toBe(false);
  });

  it('is worth asking for from a week before', () => {
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-09')).toBe(true);
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-20')).toBe(true);
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-08')).toBe(false);
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-21')).toBe(false);
  });
});

describe('readForecast', () => {
  const day = (date: string, until: string | null = null): DayWeather => ({
    date: `${date}T00:00:00.000Z`,
    low: 12,
    high: 16,
    condition: 'RAIN',
    from: null,
    until,
    atTimes: false,
    withRain: false,
    sunrise: '07:20',
    sunset: '17:20',
  });
  const trip = (startDate: string, endDate: string) => ({
    startDate,
    endDate,
    destination: 'Lisbon, Portugal',
  });
  const now = { today: '2026-11-17', time: '12:30' };

  it('leaves out a day that ended', () => {
    const list = [day('2026-11-16'), day('2026-11-17')];
    const all = readForecast(list, trip('2026-11-16', '2026-11-17'), now, false);
    expect([...all.byDay.keys()]).toEqual(['2026-11-17']);
    expect(all.ends).toBeNull();
  });

  it('says how far it reaches from the dates alone, so nothing moves when it comes', () => {
    for (const loading of [true, false]) {
      const long = readForecast([], trip('2026-11-16', '2026-11-26'), now, loading);
      expect(long.reaches).toBe(true);
      expect(long.ends).toBe(
        'The forecast reaches Tue, Nov 24. Later days fill in as they get closer.',
      );
      expect(readForecast([], trip('2026-11-16', '2026-11-24'), now, loading).ends).toBeNull();
    }
    const far = readForecast([], trip('2026-11-25', '2026-11-28'), now, false);
    expect(far.reaches).toBe(false);
    expect(far.ends).toBe('The forecast appears a week before each day.');
  });

  it('says why a day has none', () => {
    const read = (loading: boolean) =>
      readForecast([day('2026-11-17')], trip('2026-11-16', '2026-11-26'), now, loading);
    expect(dayNote('2026-11-16', read(false))).toBeNull();
    expect(dayNote('2026-11-17', read(false))).toBeNull();
    expect(dayNote('2026-11-18', read(true))).toBeNull();
    expect(dayNote('2026-11-18', read(false))).toBe('No forecast available');
    expect(dayNote('2026-11-25', read(true))).toBe('Forecast available on Wed, Nov 18');
    // on the board each of them, in short
    expect(boardNote('2026-11-17', read(false))).toBeNull();
    expect(boardNote('2026-11-18', read(false))).toBe('No forecast');
    expect(boardNote('2026-11-19', read(false))).toBe('No forecast');
    expect(boardNote('2026-11-25', read(false))).toBeNull();
    expect(boardNote('2026-11-18', read(true))).toBeNull();
    // one on its way is waited for a moment, then said
    const late = readForecast([], trip('2026-11-16', '2026-11-26'), now, true, true);
    expect(dayNote('2026-11-18', late)).toBe('Checking the forecast…');
    expect(boardNote('2026-11-18', late)).toBe('Checking the forecast…');
    expect([daySoon('2026-11-18', read(true)), daySoon('2026-11-18', late)]).toEqual([true, false]);
    // a day without one can't be called fine, unless none can reach it
    expect(dayUnknown('2026-11-17', read(false))).toBe(false);
    expect(dayUnknown('2026-11-18', read(false))).toBe(true);
    expect(dayUnknown('2026-11-25', read(false))).toBe(false);
    // and a screen reader hears it with the day
    expect(forecastLabel('2026-11-18', read(false))).toBe('No forecast available');
    const far = readForecast([], trip('2026-11-25', '2026-11-28'), now, false);
    expect(forecastLabel('2026-11-25', far)).toBeNull();
  });

  describe('advice on the plans', () => {
    const stop = (id: string, start: string, end: string, booking?: object) => ({
      activity: { id, title: id, booking },
      start,
      end,
    });
    const walk = stop('Sea walk', '10:00', '11:00');
    const lunch = stop('Lunch', '13:00', '14:30');
    const bar = stop('Bar', '22:00', '01:00');
    const advise = (
      w: Partial<DayWeather>,
      stops: Parameters<typeof weatherAdvice>[1] = [walk, lunch, bar],
      date = '2026-11-18',
      time = '12:30',
    ) =>
      weatherAdvice(
        date,
        stops,
        readForecast(
          [{ ...day(date), ...w }],
          trip('2026-11-16', '2026-11-26'),
          { today: now.today, time },
          false,
        ),
      );
    const storm = { condition: 'STORM', from: '09:00', until: '12:00' } as const;
    afterEach(() => setLocale('en'));

    it('names the one plan, counts more, and says it on each', () => {
      const one = advise(storm);
      expect(one?.day).toBe('Storms in Lisbon during Sea walk');
      expect(adviceNotes(one, 'Sea walk'), 1).toEqual([
        {
          message: 'Storms expected at this time',
          activityId: 'Sea walk',
          blocking: false,
          weather: 'STORM',
        },
      ]);
      expect(adviceNotes(one, 'Lunch')).toEqual([]);
      expect(adviceNotes(null, 'Lunch')).toEqual([]);
      expect(advise({ ...storm, until: '14:00', withRain: true })?.day).toBe(
        'Rain and storms in Lisbon during 2 activities',
      );
      setLocale('he');
      expect(advise(storm)?.day).toBe('סופות ב-\u2068Lisbon\u2069 בזמן \u2068Sea walk\u2069');
      expect(advise(storm)?.plans.get('Sea walk'), 1).toBe('צפי לסופות בשעה הזאת');
    });

    it('puts a Hebrew place right after its preposition', () => {
      setLocale('he');
      expect(messagesFor().overview.weather.day.during('סופות', 'ליסבון', '3 תוכניות')).toBe(
        'סופות בליסבון בזמן 3 תוכניות',
      );
    });

    it('names the place the API looks up', () => {
      expect(forecastPlace('Lisbon, Portugal')).toBe('Lisbon');
      expect(forecastPlace('Lisbon & Porto')).toBe('Lisbon');
    });

    it('touches a plan only when their hours meet', () => {
      expect(advise({ ...storm, from: '11:00', until: '13:00' })).toBeNull();
      expect(advise({ ...storm, from: '22:00', until: null })?.day).toBe(
        'Storms in Lisbon during Bar',
      );
      // no length at all
      expect(advise(storm, [stop('Pin', '09:00', '09:00')])?.day).toBe(
        'Storms in Lisbon during Pin',
      );
      expect(advise(storm, [stop('Pin', '12:00', '12:00')])).toBeNull();
    });

    it('reads a plan for a part of the day where it fits, or as a whole when none of it is dry', () => {
      const market = {
        ...stop('Market', '14:00', '15:00'),
        activity: { id: 'm', title: 'Market', partOfDay: 'AFTERNOON' as const },
      };
      const says = (w: Partial<DayWeather>) => advise({ ...storm, ...w }, [market])?.plans.get('m');
      expect(says({ until: '14:00' })).toBeUndefined();
      expect(says({ from: '15:00', until: '18:00' })).toBeUndefined();
      expect(says({ until: '17:00' })).toBe('Storms expected around 14:00');
      expect(says({ until: '18:00' })).toBe('Storms expected at this time');
      // before it begins it has no time it fits at
      const early = { ...market, start: '11:00', end: '12:00' };
      expect(advise({ ...storm, until: '13:00' }, [early])).toBeNull();
      expect(advise({ ...storm, until: '18:00' }, [market])?.day).toBe(
        'Storms in Lisbon during Market',
      );
      // today, of what's left of it
      const now = '13:00';
      expect(
        advise({ ...storm, from: '13:00', until: '18:00' }, [market], '2026-11-17', now),
      ).not.toBeNull();
      // also when the time it fits at has just come, until its part is over
      const soaked = { ...storm, until: '20:00' };
      expect(advise(soaked, [market], '2026-11-17', '14:00')).not.toBeNull();
      expect(advise(soaked, [market], '2026-11-17', '17:30')).not.toBeNull();
      expect(advise(soaked, [market], '2026-11-17', '18:00')).toBeNull();
      expect(advise({ ...storm, until: null }, [market])?.day).toBe(
        'Storms in Lisbon during Market',
      );
    });

    it('speaks of a booked plan too: nobody else would say to call about it', () => {
      const booked = { ...walk, activity: { ...walk.activity, booking: {} } };
      expect(advise(storm, [booked])?.plans.get('Sea walk'), 1).toBe(
        'Storms expected at this time',
      );
    });

    it('says which plans a new order puts in the weather, and once what is true of all', () => {
      const messages = (
        stops: (typeof walk)[],
        before: (typeof walk)[],
        date = '2026-11-18',
        time = '12:30',
      ) => {
        const told = orderAdvice(
          date,
          stops,
          before,
          readForecast(
            [{ ...day(date), ...storm }],
            trip('2026-11-16', '2026-11-26'),
            { today: now.today, time },
            false,
          ),
        );
        return [told.all, ...stops.map((s) => told.of(s))].map((n) => n[0]?.message);
      };
      const moved = stop('Lunch', '11:00', '12:00');
      expect(messages([walk, moved], [walk, lunch])).toEqual([
        'Moves Lunch into the storms',
        'Storms expected at this time',
        'Moves into the storms',
      ]);
      expect(messages([walk, moved], [walk, moved])).toEqual([
        'Storms in Lisbon during 2 activities',
        undefined,
        undefined,
      ]);
      expect(messages([walk, lunch], [walk, moved])).toEqual([
        undefined,
        'Storms expected at this time',
        undefined,
      ]);
      expect(messages([moved, stop('Pier', '09:30', '10:00')], [lunch])[0]).toBe(
        'Moves 2 activities into the storms',
      );
      expect(messages([lunch], [lunch])).toEqual([undefined, undefined]);
      // today, one that began in the storm neither moves into it nor keeps the rest from being one
      const later = stop('Pier', '11:30', '12:00');
      const today = ['2026-11-17', '10:30'] as const;
      expect(messages([walk, moved, later], [walk, moved, later], ...today)[0]).toBe(
        'Storms in Lisbon during 2 activities',
      );
      expect(messages([stop('Sea walk', '11:00', '11:30')], [walk], ...today)[1]).toBe(
        'Storms expected at this time',
      );
    });

    it('says rain for the whole day about the day, while a plan is still ahead', () => {
      const says = (weather: Partial<DayWeather>, date = '2026-11-18', time = '12:30') =>
        rainyDay(
          date,
          [walk],
          readForecast(
            [{ ...day(date), ...weather }],
            trip('2026-11-16', '2026-11-26'),
            { today: now.today, time },
            false,
          ),
        );
      const allDay = { condition: 'RAIN', from: null, until: null, atTimes: false } as const;
      expect(says(allDay)).toBe('Rain');
      expect(says({ ...allDay, atTimes: true })).toBe('Rain at times');
      // with hours the plans say it, and a storm always does
      expect(says({ ...allDay, until: '09:00' })).toBeNull();
      expect(says({ ...allDay, condition: 'STORM' })).toBeNull();
      expect(says(allDay, '2026-11-17', '08:00')).toBe('Rain');
      expect(says(allDay, '2026-11-17', '12:30')).toBeNull();
      // a part of the day is still ahead until it is over, wherever its plan fits in
      const evening = { ...stop('Bar', '18:00', '19:00') };
      const bar = { ...evening, activity: { ...evening.activity, partOfDay: 'EVENING' as const } };
      const late = readForecast(
        [{ ...day('2026-11-17'), ...allDay }],
        trip('2026-11-16', '2026-11-26'),
        { today: '2026-11-17', time: '18:30' },
        false,
      );
      expect(rainyDay('2026-11-17', [bar], late)).toBe('Rain');
    });

    it('says it for one plan, by the hour or for the whole day', () => {
      const of = (weather: Partial<DayWeather>, id = walk.activity.id) =>
        weatherFor(
          id,
          '2026-11-18',
          [walk],
          readForecast(
            [{ ...day('2026-11-18'), ...weather }],
            trip('2026-11-16', '2026-11-26'),
            now,
            false,
          ),
        );
      const allDay = { from: null, until: null, atTimes: false };
      expect(of({ ...allDay, condition: 'STORM' })).toEqual({
        condition: 'STORM',
        message: 'Storms expected at this time',
      });
      expect(of({ ...allDay, condition: 'RAIN', atTimes: true })).toEqual({
        condition: 'RAIN',
        message: 'Rain at times',
      });
      expect(of({ ...allDay, condition: 'CLEAR' })).toBeNull();
      expect(of({ ...allDay, condition: 'RAIN' }, 'another')).toBeNull();
    });

    it('keeps a line for each day to choose from, whatever comes', () => {
      const from = (days: DayWeather[], loading: boolean, date = '2026-11-18') =>
        dayOption(date, readForecast(days, trip('2026-11-16', '2026-12-26'), now, loading));
      expect(from([{ ...day('2026-11-18'), ...storm }], false)?.icon).toBeTruthy();
      expect(from([], true)).toEqual({ detail: 'Checking the forecast…', icon: null });
      expect(from([], false)).toEqual({ detail: 'No forecast', icon: null });
      expect(from([], true, '2026-12-20')).toBeNull();
    });

    it('tells its backups, which share its time', () => {
      expect(backupNotes(adviceNotes(advise(storm), 'Sea walk'), 1).map((n) => n.message)).toEqual([
        'Storms expected at this time, so check that the backup is indoors',
      ]);
      expect(backupNotes([{ message: 'No break for lunch' }], 1)).toEqual([]);
      expect(backupNotes(undefined, 1)).toEqual([]);
    });

    it('says nothing about plans that began, or weather that is no trouble', () => {
      expect(advise(storm, [walk], '2026-11-17', '10:00')).toBeNull();
      expect(advise({ ...storm, from: null }, [walk], '2026-11-17', '09:30')).not.toBeNull();
      expect(advise({ ...storm, condition: 'FOG' })).toBeNull();
      expect(
        weatherAdvice(
          '2026-11-19',
          [walk],
          readForecast([], trip('2026-11-16', '2026-11-26'), now, false),
        ),
      ).toBeNull();
    });

    it('takes rain only when it has hours, storms and snow always', () => {
      expect(advise({ from: '09:00' })?.plans.size).toBe(3);
      expect(advise({})).toBeNull();
      expect(advise({ from: '09:00', atTimes: true })).toBeNull();
      expect(advise({ condition: 'SNOW' })?.day).toBe('Snow in Lisbon during 3 activities');
      const passing = advise({ condition: 'STORM', atTimes: true }, [walk]);
      expect([passing?.day, passing?.plans.get('Sea walk')]).toEqual([
        'Storms at times in Lisbon during Sea walk',
        'Storms at times',
      ]);
      // nobody checked the hours before 07:00
      expect(advise({ ...storm, from: null }, [stop('Sunrise', '05:30', '06:30')])).toBeNull();
    });
  });

  it("asks again once today's rain is over", () => {
    const outdated = (until: string | null) =>
      readForecast([day('2026-11-17', until)], trip('2026-11-17', '2026-11-17'), now, false)
        .outdated;
    expect(outdated('12:00')).toBe(true);
    expect(outdated('13:00')).toBe(false);
    expect(outdated(null)).toBe(false);
  });
});
