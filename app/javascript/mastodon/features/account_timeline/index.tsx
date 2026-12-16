import { useCallback, useEffect, useMemo } from 'react';
import type { FC } from 'react';

import classNames from 'classnames';
import { useParams } from 'react-router';

import { List as ImmutableList } from 'immutable';

import {
  expandTimelineByKey,
  isNonStatusId,
  timelineKey,
} from '@/mastodon/actions/timelines_typed';
import { AccountHeader } from '@/mastodon/components/account_header';
import { Column } from '@/mastodon/components/column';
import { LoadingIndicator } from '@/mastodon/components/loading_indicator';
import { RemoteHint } from '@/mastodon/components/remote_hint';
import StatusList from '@/mastodon/components/status_list';
import { ProfileEmptyMessage } from '@/mastodon/features/community/profile/empty_message';
import { ProfileColumnHeader } from '@/mastodon/features/community/profile/profile_column_header';
import { TaggedNotice } from '@/mastodon/features/community/profile/tagged_notice';
import { useProfileVisibility } from '@/mastodon/features/community/profile/use_profile_visibility';
import { useTimelineResetCount } from '@/mastodon/features/community/profile/use_timeline_reset_count';
import { BundleColumnError } from '@/mastodon/features/ui/components/bundle_column_error';
import { useAccountId } from '@/mastodon/hooks/useAccountId';
import { selectTimelineByKey } from '@/mastodon/selectors/timelines';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';

import {
  AccountTimelineContext,
  useAccountContextValue,
} from './hooks/useAccountContext';
import { usePinnedStatusIds } from './hooks/usePinned';
import classes from './styles.module.scss';

const emptyList = ImmutableList<string>();

const AccountTimeline: FC<{ multiColumn: boolean; withReplies?: boolean }> = ({
  multiColumn,
  withReplies = false,
}) => {
  const accountId = useAccountId();
  const accountContext = useAccountContextValue(accountId);

  // Null means accountId does not exist (e.g. invalid acct). Undefined means loading.
  if (accountId === null) {
    return <BundleColumnError multiColumn={multiColumn} errorType='routing' />;
  }

  if (!accountId) {
    return (
      <Column bindToDocument={!multiColumn}>
        <LoadingIndicator />
      </Column>
    );
  }

  // Add this key to remount the timeline when accountId changes.
  return (
    <AccountTimelineContext.Provider value={accountContext}>
      <InnerTimeline
        accountId={accountId}
        key={accountId}
        multiColumn={multiColumn}
        withReplies={withReplies}
      />
    </AccountTimelineContext.Provider>
  );
};

const InnerTimeline: FC<{
  accountId: string;
  multiColumn: boolean;
  withReplies: boolean;
}> = ({ accountId, multiColumn, withReplies }) => {
  const { tagged } = useParams<{ tagged?: string }>();
  // 이 서버: 게시물 탭은 아무도 멘션하지 않은 글만, 답글 탭은 전부 보여 준다.
  // 해시태그로 거른 주소는 공식 기본값(부스트 포함, 답글 제외)을 따른다.
  const key = timelineKey({
    type: 'account',
    userId: accountId,
    tagged,
    boosts: true,
    replies: !tagged,
    withoutMentions: !tagged && !withReplies,
  });

  const timeline = useAppSelector((state) => selectTimelineByKey(state, key));
  const { unavailable, forceEmpty } = useProfileVisibility(accountId);

  const resetCount = useTimelineResetCount(key);

  const dispatch = useAppDispatch();
  useEffect(() => {
    if (accountId) {
      dispatch(expandTimelineByKey({ key }));
    }
  }, [accountId, dispatch, key, resetCount]);

  const handleLoadMore = useCallback(
    (maxId: number) => {
      if (accountId) {
        dispatch(expandTimelineByKey({ key, maxId }));
      }
    },
    [accountId, dispatch, key],
  );

  const { isLoading: isPinnedLoading, statusIds: pinnedStatusIds } =
    usePinnedStatusIds({
      accountId,
      tagged,
      // 고정 글은 게시물 탭에만 보인다.
      forceEmptyState: forceEmpty || withReplies,
    });

  const isLoading = !!timeline?.isLoading || isPinnedLoading;

  // 고정 글은 맨 위에 한 번만 보여 준다.
  const allIds = timeline?.items;
  const statusIds = useMemo(() => {
    if (!allIds || forceEmpty) {
      return emptyList;
    }
    return pinnedStatusIds?.size
      ? allIds.filterNot((id) => pinnedStatusIds.includes(id))
      : allIds;
  }, [allIds, forceEmpty, pinnedStatusIds]);

  return (
    <Column bindToDocument={!multiColumn}>
      <ProfileColumnHeader accountId={accountId} multiColumn={multiColumn} />

      <StatusList
        alwaysPrepend
        prepend={
          <>
            <AccountHeader accountId={accountId} hideTabs={unavailable} />
            {tagged && !unavailable && (
              <TaggedNotice accountId={accountId} tagged={tagged} />
            )}
          </>
        }
        append={<RemoteHint accountId={accountId} />}
        scrollKey='account_timeline'
        // We want to have this component when timeline is undefined (loading),
        // because if we don't the prepended component will re-render with every filter change.
        statusIds={statusIds}
        // 고정 글을 뺀 목록이 아니라 실제로 받은 마지막 글 다음부터 이어 받는다.
        lastId={allIds?.findLast((id) => !isNonStatusId(id))}
        featuredStatusIds={pinnedStatusIds}
        isLoading={isLoading}
        hasMore={!forceEmpty && !!timeline?.hasMore}
        onLoadMore={handleLoadMore}
        emptyMessage={<ProfileEmptyMessage accountId={accountId} />}
        bindToDocument={!multiColumn}
        timelineId='account'
        withCounters
        className={classNames(classes.statusWrapper)}
      />
    </Column>
  );
};

// eslint-disable-next-line import/no-default-export
export default AccountTimeline;
