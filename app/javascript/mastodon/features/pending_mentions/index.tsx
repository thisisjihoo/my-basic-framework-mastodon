import { useRef, useEffect, useCallback } from 'react';

import { defineMessages, useIntl, FormattedMessage } from 'react-intl';

import { Helmet } from '@unhead/react/helmet';

import ReplyAllIcon from '@/material-icons/400-24px/reply_all.svg?react';
import {
  clearTimeline,
  expandPendingMentionsTimeline,
  PENDING_MENTIONS_TIMELINE_ID,
} from 'mastodon/actions/timelines';
import { Column } from 'mastodon/components/column';
import type { ColumnRef } from 'mastodon/components/column';
import { ColumnHeader } from 'mastodon/components/column_header';
import StatusListContainer from 'mastodon/features/ui/containers/status_list_container';
import { useAppDispatch } from 'mastodon/store';

const messages = defineMessages({
  heading: {
    id: 'column.pending_mentions',
    defaultMessage: 'Mentions to reply',
  },
});

// 답장할 멘션: 나에게 온 멘션 중 아직 답글도 마음도 남기지 않은 글
export const PendingMentions: React.FC<{
  multiColumn: boolean;
}> = ({ multiColumn }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const columnRef = useRef<ColumnRef>(null);

  const handleHeaderClick = useCallback(() => {
    columnRef.current?.scrollTop();
  }, []);

  const handleLoadMore = useCallback(
    (maxId: string) => {
      void dispatch(expandPendingMentionsTimeline({ maxId }));
    },
    [dispatch],
  );

  // 다른 화면에서 답글·마음을 남겼을 수 있으니 열 때마다 새로 불러온다
  useEffect(() => {
    dispatch(clearTimeline(PENDING_MENTIONS_TIMELINE_ID));
    void dispatch(expandPendingMentionsTimeline());
  }, [dispatch]);

  const emptyMessage = (
    <FormattedMessage
      id='empty_column.pending_mentions'
      defaultMessage='No mentions waiting for a reply.'
    />
  );

  return (
    <Column
      bindToDocument={!multiColumn}
      ref={columnRef}
      label={intl.formatMessage(messages.heading)}
    >
      <ColumnHeader
        icon='reply-all'
        iconComponent={ReplyAllIcon}
        title={intl.formatMessage(messages.heading)}
        onClick={handleHeaderClick}
        multiColumn={multiColumn}
      />

      <StatusListContainer
        timelineId={PENDING_MENTIONS_TIMELINE_ID}
        onLoadMore={handleLoadMore}
        trackScroll
        scrollKey='pending_mentions'
        emptyMessage={emptyMessage}
        bindToDocument={!multiColumn}
      />

      <Helmet>
        <title>{intl.formatMessage(messages.heading)}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </Column>
  );
};

// eslint-disable-next-line import/no-default-export
export default PendingMentions;
