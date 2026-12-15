import { useCallback, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { Link } from 'react-router-dom';

import type { List as ImmutableList, Map as ImmutableMap } from 'immutable';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import { cancelReplyCompose } from 'mastodon/actions/compose';
import { Avatar } from 'mastodon/components/avatar';
import { DisplayName } from 'mastodon/components/display_name';
import { IconButton } from 'mastodon/components/icon_button';
import { EmbeddedStatusContent } from 'mastodon/features/notifications_v2/components/embedded_status_content';
import { me } from 'mastodon/initial_state';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { Collapsible } from './collapsible';
import { ComposeHeader } from './compose_header';

const messages = defineMessages({
  close: { id: 'community.compose.close_reply', defaultMessage: 'Close reply' },
});

type Mention = ImmutableMap<string, string>;

// 답글을 쓸 때 위에 보이는 원글과 스레드 선(시안 1안).
// 원글 작성자 사진 아래로 선이 내려와 내 사진으로 이어진다.
export const ReplyIndicator: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const inReplyToId = useAppSelector(
    (state) => state.compose.get('in_reply_to') as string | null,
  );
  const status = useAppSelector((state) =>
    inReplyToId ? state.statuses.get(inReplyToId) : undefined,
  );
  const account = useAppSelector((state) =>
    state.accounts.get(status?.get('account') as string),
  );

  const [cwOpen, setCwOpen] = useState(false);

  const handleClose = useCallback(() => {
    dispatch(cancelReplyCompose());
  }, [dispatch]);

  const handleToggleCw = useCallback(() => {
    setCwOpen((value) => !value);
  }, []);

  if (!status || !account) {
    return null;
  }

  const mentions = (status.get('mentions') ?? []) as ImmutableList<Mention>;
  // 받는 사람: 원글 작성자와 원글의 멘션. 나는 뺀다(내 글에 답글을 달 때도).
  const recipients: string[] = [];
  if (account.id !== me) {
    recipients.push(`@${account.acct}`);
  }
  mentions.forEach((mention) => {
    const handle = `@${mention.get('acct')}`;
    if (mention.get('id') !== me && !recipients.includes(handle)) {
      recipients.push(handle);
    }
  });

  const mediaCount = (status.get('media_attachments') as ImmutableList<unknown>)
    .size;
  const hasPoll = !!status.get('poll');
  const spoilerText = status.get('spoiler_text') as string;
  // 내용 경고가 있는 원글은 본문을 접어 두고 경고 문구만 보여 준다.
  const bodyHidden = !!spoilerText && !cwOpen;

  return (
    <div className='community-reply'>
      <div className='community-reply__target'>
        <div className='community-reply__gutter'>
          <Link to={`/@${account.acct}`} title={`@${account.acct}`}>
            <Avatar account={account} size={48} />
          </Link>
          <span className='community-reply__line' aria-hidden='true' />
        </div>

        <div className='community-reply__main'>
          <div className='community-reply__who'>
            <DisplayName account={account} variant='simple' />{' '}
            <span className='community-reply__handle'>@{account.acct}</span>
          </div>
          {spoilerText && (
            <div className='community-reply__cw'>
              <FormattedMessage
                id='community.compose.content_warning'
                defaultMessage='Content warning: {text}'
                values={{ text: spoilerText }}
              />{' '}
              <button
                type='button'
                className='community-collapsible__toggle'
                aria-expanded={cwOpen}
                onClick={handleToggleCw}
              >
                {cwOpen ? (
                  <FormattedMessage
                    id='community.compose.hide_content'
                    defaultMessage='Hide content'
                  />
                ) : (
                  <FormattedMessage
                    id='community.compose.show_content'
                    defaultMessage='Show content'
                  />
                )}
              </button>
            </div>
          )}
          {!bodyHidden && (
            <Collapsible key={status.get('id') as string}>
              <EmbeddedStatusContent
                className='community-reply__content translate'
                status={status}
              />
            </Collapsible>
          )}
          {!bodyHidden && (mediaCount > 0 || hasPoll) && (
            <div className='community-reply__extra'>
              {mediaCount > 0 && (
                <FormattedMessage
                  id='community.compose.has_attachment'
                  defaultMessage='Has attachments'
                />
              )}
              {mediaCount > 0 && hasPoll && ' · '}
              {hasPoll && (
                <FormattedMessage
                  id='community.compose.has_poll'
                  defaultMessage='Has a poll'
                />
              )}
            </div>
          )}
        </div>

        <IconButton
          className='community-compose__close'
          title={intl.formatMessage(messages.close)}
          icon='times'
          iconComponent={CloseIcon}
          onClick={handleClose}
        />
      </div>

      <ComposeHeader>
        {recipients.length > 0 ? (
          <FormattedMessage
            id='community.compose.replying_to'
            defaultMessage='Replying to {names}'
            values={{
              names: (
                <span className='community-reply__to'>
                  {recipients.join(' ')}
                </span>
              ),
            }}
          />
        ) : undefined}
      </ComposeHeader>
    </div>
  );
};
