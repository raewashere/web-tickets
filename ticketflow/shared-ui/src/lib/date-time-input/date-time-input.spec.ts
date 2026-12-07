import { TestBed } from '@angular/core/testing';
import {
  DateTimeInputComponent,
  formatMxDateKeystroke,
  formatTime24Keystroke,
  parseMxDateString,
  parseTime24String,
  splitIsoToMxDisplay,
} from './date-time-input';

describe('DateTimeInputComponent & dd/MM/yyyy helpers', () => {
  it('parses valid dd/MM/yyyy dates and rejects invalid calendar dates', () => {
    expect(parseMxDateString('06/12/2026')).toEqual({ year: 2026, month: 12, day: 6 });
    expect(parseMxDateString('29/02/2028')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseMxDateString('29/02/2026')).toBeNull();
    expect(parseMxDateString('31/04/2026')).toBeNull();
    expect(parseMxDateString('12/13/2026')).toBeNull();
    expect(parseMxDateString('2026-12-06')).toBeNull();
  });

  it('parses valid 24h HH:mm strings and rejects invalid hours/minutes', () => {
    expect(parseTime24String('00:00')).toEqual({ hours: 0, minutes: 0 });
    expect(parseTime24String('21:30')).toEqual({ hours: 21, minutes: 30 });
    expect(parseTime24String('24:00')).toBeNull();
    expect(parseTime24String('12:60')).toBeNull();
  });

  it('splits ISO datetime into dd/MM/yyyy and HH:mm cleanly', () => {
    expect(splitIsoToMxDisplay('2026-12-06T20:30')).toEqual({
      dateText: '06/12/2026',
      isoDate: '2026-12-06',
      timeText: '20:30',
    });
    expect(splitIsoToMxDisplay('2026-06-15')).toEqual({
      dateText: '15/06/2026',
      isoDate: '2026-06-15',
      timeText: '',
    });
  });

  it('auto-formats keystrokes into dd/MM/yyyy and HH:mm without trapping deletion', () => {
    expect(formatMxDateKeystroke('06122026', '')).toBe('06/12/2026');
    expect(formatMxDateKeystroke('0612', '06/1')).toBe('06/12');
    expect(formatMxDateKeystroke('06/', '06/1')).toBe('06');
    expect(formatTime24Keystroke('2030', '')).toBe('20:30');
    expect(formatTime24Keystroke('20:', '20:3')).toBe('20');
  });

  it('converts dd/MM/yyyy + HH:mm user edits back to ISO local YYYY-MM-DDTHH:mm', async () => {
    await TestBed.configureTestingModule({
      imports: [DateTimeInputComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(DateTimeInputComponent);
    const component = fixture.componentInstance;
    const emitted: string[] = [];
    component.registerOnChange((val) => emitted.push(val));

    component.writeValue('2026-12-06T21:15');
    expect(component.dateText()).toBe('06/12/2026');
    expect(component.timeText()).toBe('21:15');

    component.onDateTextInput({
      target: { value: '18072027' },
    } as unknown as Event);
    expect(component.dateText()).toBe('18/07/2027');
    expect(emitted[emitted.length - 1]).toBe('2027-07-18T21:15');

    component.onTimeTextInput({
      target: { value: '1945' },
    } as unknown as Event);
    expect(component.timeText()).toBe('19:45');
    expect(emitted[emitted.length - 1]).toBe('2027-07-18T19:45');
  });
});
