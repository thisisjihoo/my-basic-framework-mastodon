import { useCallback, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import {
  authorizeFollowRequest,
  rejectFollowRequest,
} from '@/mastodon/actions/accounts';
import { Icon } from '@/mastodon/components/icon';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { useAppDispatch } from '@/mastodon/store';
import CheckIcon from '@/material-icons/400-24px/check.svg?react';
import CloseIcon from '@/material-icons/400-24px/close.svg?react';

import { AccountRow } from './account_row';

const messages = defineMessages({
  accept: {
    id: 'community.follow_request.accept',
    defaultMessage: 'Accept request from {name}',
  },
  reject: {
    id: 'community.follow_request.reject',
    defaultMessage: 'Reject request from {name}',
  },
});

// 팔로우 요청 한 줄(시안 FollowRequests). 결과 안내는 액션이 띄운다.
export const FollowRequestRow: React.FC<{ accountId: string }> = ({
  accountId,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const account = useAccount(accountId);
  const [pending, setPending] = useState(false);

  // 처리 중에 또 누르면 이미 없어진 요청이라 오류가 나므로 끝날 때까지 막는다.
  const respond = useCallback(
    async (action: typeof authorizeFollowRequest) => {
      setPending(true);
      await dispatch(action(accountId));
      setPending(false);
    },
    [dispatch, accountId],
  );
  const handleAccept = useCallback(() => {
    void respond(authorizeFollowRequest);
  }, [respond]);
  const handleReject = useCallback(() => {
    void respond(rejectFollowRequest);
  }, [respond]);

  if (!account) {
    return null;
  }

  const name = account.display_name.trim() || account.username;
  const acceptLabel = intl.formatMessage(messages.accept, { name });
  const rejectLabel = intl.formatMessage(messages.reject, { name });

  return (
    <AccountRow accountId={accountId}>
      <button
        type='button'
        className='community-request-button community-request-button--accept'
        aria-label={acceptLabel}
        title={acceptLabel}
        disabled={pending}
        onClick={handleAccept}
      >
        <Icon id='check' icon={CheckIcon} />
      </button>
      <button
        type='button'
        className='community-request-button community-request-button--reject'
        aria-label={rejectLabel}
        title={rejectLabel}
        disabled={pending}
        onClick={handleReject}
      >
        <Icon id='times' icon={CloseIcon} />
      </button>
    </AccountRow>
  );
};
