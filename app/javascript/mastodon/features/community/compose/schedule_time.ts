// 예약 시각은 보는 사람의 기기 시간대와 상관없이 언제나 한국 시간으로 다룬다.
// 한국은 서머타임이 없어서 9시간 차이로 고정해도 된다.
export const SCHEDULE_TIME_ZONE = 'Asia/Seoul';

const MINUTE = 60 * 1000;
const KST_OFFSET = 9 * 60 * MINUTE;

// 서버(ScheduledStatus::MINIMUM_OFFSET)와 같은 값
const MINIMUM_OFFSET = 5 * MINUTE;

export interface ScheduleParts {
  date: string; // 2026-12-18
  time: string; // 09:00
}

export const toScheduleParts = (timestamp: number): ScheduleParts => {
  const iso = new Date(timestamp + KST_OFFSET).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
};

// 날짜나 시각이 비어 있거나 잘못되면 null
export const fromScheduleParts = ({
  date,
  time,
}: ScheduleParts): Date | null => {
  if (!date || !time) {
    return null;
  }

  const result = new Date(`${date}T${time.slice(0, 5)}:00+09:00`);
  return Number.isNaN(result.getTime()) ? null : result;
};

// 서버는 시각이 이미 지났으면 예약하지 않고 바로 게시한다.
// 그래서 보내기 전에 여기서 먼저 걸러야 한다.
export const isTooSoon = (date: Date, now: number) =>
  date.getTime() <= now + MINIMUM_OFFSET;

export const inOneHour = (now: number) => toScheduleParts(now + 60 * MINUTE);

export const tonight = (now: number): ScheduleParts => ({
  date: toScheduleParts(now).date,
  time: '21:00',
});

export const tomorrowMorning = (now: number): ScheduleParts => ({
  date: toScheduleParts(now + 24 * 60 * MINUTE).date,
  time: '09:00',
});
