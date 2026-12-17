import { useCallback, useEffect, useId, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { Map as ImmutableMap } from 'immutable';

import { changeComposeSchedule } from 'mastodon/actions/compose_typed';
import { IconButton } from 'mastodon/components/icon_button';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import type { ScheduleParts } from './schedule_time';
import {
  fromScheduleParts,
  inOneHour,
  isTooSoon,
  SCHEDULE_TIME_ZONE,
  tomorrowMorning,
  tonight,
} from './schedule_time';

const messages = defineMessages({
  toggle: { id: 'community.schedule.toggle', defaultMessage: 'Schedule' },
  date: { id: 'community.schedule.date', defaultMessage: 'Date' },
  time: { id: 'community.schedule.time', defaultMessage: 'Time' },
});

const SCHEDULE_BOX_ID = 'community-schedule';

const useComposeSchedule = (): ScheduleParts | null => {
  const schedule = useAppSelector(
    (state) =>
      state.compose.get('schedule') as ImmutableMap<string, string> | null,
  );

  return schedule
    ? { date: schedule.get('date', ''), time: schedule.get('time', '') }
    : null;
};

export const ScheduleIcon: React.FC<React.SVGProps<SVGSVGElement>> = (
  props,
) => (
  <svg
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2'
    strokeLinecap='round'
    strokeLinejoin='round'
    {...props}
  >
    <path d='M20 10V7a2 2 0 00-2-2H6a2 2 0 00-2 2v11a2 2 0 002 2h5M8 3v4M16 3v4M4 10h16M17 15.5V17l1.2 1' />
    <circle cx='17' cy='17' r='4' />
  </svg>
);

export const ScheduleButton: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const active = useComposeSchedule() !== null;

  const handleClick = useCallback(() => {
    dispatch(changeComposeSchedule(active ? null : inOneHour(Date.now())));
  }, [dispatch, active]);

  return (
    <IconButton
      title={intl.formatMessage(messages.toggle)}
      icon='schedule'
      iconComponent={ScheduleIcon}
      active={active}
      expanded={active}
      ariaControls={SCHEDULE_BOX_ID}
      onClick={handleClick}
      inverted
    />
  );
};

// 날짜·시각 칸에서 엔터를 눌러도 글이 올라가지 않게 한다.
const ignoreEnter = (event: React.KeyboardEvent) => {
  if (event.key === 'Enter') {
    event.preventDefault();
  }
};

export const ScheduleFields: React.FC<{
  value: ScheduleParts;
  onChange: (value: ScheduleParts) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => {
  const intl = useIntl();

  const handleDateChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange({ ...value, date: event.target.value });
    },
    [onChange, value],
  );
  const handleTimeChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange({ ...value, time: event.target.value });
    },
    [onChange, value],
  );

  return (
    <div className='community-schedule__fields'>
      <input
        type='date'
        aria-label={intl.formatMessage(messages.date)}
        value={value.date}
        onChange={handleDateChange}
        onKeyDown={ignoreEnter}
        disabled={disabled}
      />
      <input
        type='time'
        aria-label={intl.formatMessage(messages.time)}
        value={value.time}
        onChange={handleTimeChange}
        onKeyDown={ignoreEnter}
        disabled={disabled}
      />
    </div>
  );
};

export const ScheduledTime: React.FC<{ value: Date | string }> = ({
  value,
}) => {
  const intl = useIntl();

  return (
    <>
      {intl.formatDate(value, {
        timeZone: SCHEDULE_TIME_ZONE,
        month: 'long',
        day: 'numeric',
      })}{' '}
      {intl.formatTime(value, {
        timeZone: SCHEDULE_TIME_ZONE,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })}
    </>
  );
};

export const TooSoonMessage: React.FC = () => (
  <FormattedMessage
    id='community.schedule.too_soon'
    defaultMessage='Pick a time more than 5 minutes from now.'
  />
);

const QuickButton: React.FC<{
  pick: (now: number) => ScheduleParts;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ pick, disabled, children }) => {
  const dispatch = useAppDispatch();
  const handleClick = useCallback(() => {
    dispatch(changeComposeSchedule(pick(Date.now())));
  }, [dispatch, pick]);

  return (
    <button
      type='button'
      className='community-schedule__pill'
      onClick={handleClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
};

// 상자를 열어 둔 채 시간이 흘러도 "너무 이르다"는 안내가 맞게 나오도록 한다.
const useNow = () => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 10_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return now;
};

// 글쓰기 상자 아래의 예약 설정. 예약 버튼을 눌렀을 때만 보인다.
export const ScheduleBox: React.FC = () => {
  const schedule = useComposeSchedule();

  return schedule && <ScheduleSettings schedule={schedule} />;
};

const ScheduleSettings: React.FC<{ schedule: ScheduleParts }> = ({
  schedule,
}) => {
  const dispatch = useAppDispatch();
  const titleId = useId();
  const now = useNow();

  const handleChange = useCallback(
    (value: ScheduleParts) => {
      dispatch(changeComposeSchedule(value));
    },
    [dispatch],
  );

  const scheduledAt = fromScheduleParts(schedule);
  const tonightAt = fromScheduleParts(tonight(now));

  return (
    <div
      id={SCHEDULE_BOX_ID}
      className='community-schedule'
      role='group'
      aria-labelledby={titleId}
    >
      <b id={titleId}>
        <FormattedMessage
          id='community.schedule.title'
          defaultMessage='Schedule (Korean time)'
        />
      </b>

      <ScheduleFields value={schedule} onChange={handleChange} />

      <div className='community-schedule__pills'>
        <QuickButton pick={inOneHour}>
          <FormattedMessage
            id='community.schedule.in_one_hour'
            defaultMessage='In 1 hour'
          />
        </QuickButton>
        <QuickButton
          pick={tonight}
          disabled={!tonightAt || isTooSoon(tonightAt, now)}
        >
          <FormattedMessage
            id='community.schedule.tonight'
            defaultMessage='Tonight at 9'
          />
        </QuickButton>
        <QuickButton pick={tomorrowMorning}>
          <FormattedMessage
            id='community.schedule.tomorrow_morning'
            defaultMessage='Tomorrow at 9 am'
          />
        </QuickButton>
      </div>

      <div aria-live='polite' className='community-schedule__when'>
        {scheduledAt && !isTooSoon(scheduledAt, now) ? (
          <FormattedMessage
            id='community.schedule.when'
            defaultMessage='Will be posted at {time}.'
            values={{
              time: (
                <b>
                  <ScheduledTime value={scheduledAt} />
                </b>
              ),
            }}
          />
        ) : (
          <span className='community-schedule__error'>
            <TooSoonMessage />
          </span>
        )}
      </div>

      <div className='community-schedule__hint'>
        <FormattedMessage
          id='community.schedule.hint'
          defaultMessage='You can schedule from 5 minutes ahead, up to 25 posts a day and 300 in total.'
        />
      </div>
    </div>
  );
};
