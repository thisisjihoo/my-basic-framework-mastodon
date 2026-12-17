import { useCallback, useEffect, useRef } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { Helmet } from '@unhead/react/helmet';

import { ScheduleIcon } from '@/mastodon/features/community/compose/schedule_controls';
import { fetchScheduledStatuses } from '@/mastodon/reducers/slices/scheduled_statuses';
import { Column } from 'mastodon/components/column';
import type { ColumnRef } from 'mastodon/components/column';
import { ColumnHeader } from 'mastodon/components/column_header';
import { LoadingIndicator } from 'mastodon/components/loading_indicator';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { ScheduledStatusItem } from './item';

const messages = defineMessages({
  heading: {
    id: 'column.scheduled_statuses',
    defaultMessage: 'Scheduled posts',
  },
});

// 서버(ScheduledStatus::TOTAL_LIMIT)와 같은 값
const TOTAL_LIMIT = 300;

// 예약 게시물: 내가 예약한 글의 목록. 늦게 게시될 글이 위에 온다.
export const ScheduledStatuses: React.FC<{ multiColumn: boolean }> = ({
  multiColumn,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const columnRef = useRef<ColumnRef>(null);
  const { items, fetchedAt, failed } = useAppSelector(
    (state) => state.scheduledStatuses,
  );

  const handleHeaderClick = useCallback(() => {
    columnRef.current?.scrollTop();
  }, []);

  const handleReload = useCallback(() => {
    void dispatch(fetchScheduledStatuses());
  }, [dispatch]);

  // 그 사이 게시된 글이 있을 수 있으니 열 때와 다른 창에서 돌아올 때 새로 불러온다.
  useEffect(() => {
    handleReload();

    window.addEventListener('focus', handleReload);
    return () => {
      window.removeEventListener('focus', handleReload);
    };
  }, [handleReload]);

  return (
    <Column
      bindToDocument={!multiColumn}
      ref={columnRef}
      label={intl.formatMessage(messages.heading)}
    >
      <ColumnHeader
        icon='schedule'
        iconComponent={ScheduleIcon}
        title={intl.formatMessage(messages.heading)}
        onClick={handleHeaderClick}
        multiColumn={multiColumn}
      />

      <div className='scrollable scrollable--flex'>
        {items ? (
          <>
            <div className='community-scheduled__count'>
              <FormattedMessage
                id='community.scheduled.count'
                defaultMessage='{count} of {max} posts'
                values={{ count: items.length, max: TOTAL_LIMIT }}
              />
            </div>

            {items.map((item) => (
              <ScheduledStatusItem
                key={item.id}
                item={item}
                fetchedAt={fetchedAt}
              />
            ))}

            {items.length === 0 && (
              <div className='empty-column-indicator'>
                <FormattedMessage
                  id='empty_column.scheduled_statuses'
                  defaultMessage='No scheduled posts. Use the schedule button when writing a post.'
                />
              </div>
            )}
          </>
        ) : failed ? (
          <div className='empty-column-indicator'>
            <button
              type='button'
              className='link-button'
              onClick={handleReload}
            >
              <FormattedMessage
                id='community.scheduled.retry'
                defaultMessage='Could not load. Try again'
              />
            </button>
          </div>
        ) : (
          <LoadingIndicator />
        )}
      </div>

      <Helmet>
        <title>{intl.formatMessage(messages.heading)}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </Column>
  );
};

// eslint-disable-next-line import/no-default-export
export default ScheduledStatuses;
