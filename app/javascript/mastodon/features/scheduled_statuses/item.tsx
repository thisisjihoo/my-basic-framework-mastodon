import { Fragment, useCallback, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { openModal } from '@/mastodon/actions/modal';
import type { ApiScheduledStatusJSON } from '@/mastodon/api_types/scheduled_statuses';
import { EmojiHTML } from '@/mastodon/components/emoji/html';
import {
  ScheduledTime,
  ScheduleFields,
  TooSoonMessage,
} from '@/mastodon/features/community/compose/schedule_controls';
import {
  fromScheduleParts,
  isTooSoon,
  toScheduleParts,
} from '@/mastodon/features/community/compose/schedule_time';
import {
  deleteScheduledStatus,
  fetchScheduledStatuses,
  updateScheduledStatus,
} from '@/mastodon/reducers/slices/scheduled_statuses';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';

const messages = defineMessages({
  public: { id: 'privacy.public.short', defaultMessage: 'Public' },
  unlisted: { id: 'privacy.unlisted.short', defaultMessage: 'Quiet public' },
  private: { id: 'privacy.private.short', defaultMessage: 'Followers' },
  direct: { id: 'privacy.direct.short', defaultMessage: 'Private mention' },
  deleteTitle: {
    id: 'community.scheduled.delete_title',
    defaultMessage: 'Delete this scheduled post?',
  },
  deleteMessage: {
    id: 'community.scheduled.delete_message',
    defaultMessage: 'It will not be posted, and the text cannot be restored.',
  },
  deleteConfirm: {
    id: 'community.scheduled.delete',
    defaultMessage: 'Delete',
  },
});

// 서버는 5분마다 게시할 글을 찾는다. 그보다 넉넉히 지났는데도 남아 있으면 게시하지 못한 글이다.
const OVERDUE = 10 * 60 * 1000;

const Meta: React.FC<{ item: ApiScheduledStatusJSON }> = ({ item }) => {
  const { params, media_attachments: media } = item;
  const onlyImages = media.every(({ type }) => type === 'image');

  const parts: React.ReactNode[] = [
    params.in_reply_to_id && (
      <FormattedMessage id='community.scheduled.reply' defaultMessage='Reply' />
    ),
    params.quoted_status_id && (
      <FormattedMessage
        id='community.scheduled.quote'
        defaultMessage='With a quote'
      />
    ),
    media.length > 0 &&
      (onlyImages ? (
        <FormattedMessage
          id='community.scheduled.photos'
          defaultMessage='{count, plural, one {# photo} other {# photos}}'
          values={{ count: media.length }}
        />
      ) : (
        <FormattedMessage
          id='community.scheduled.files'
          defaultMessage='{count, plural, one {# attachment} other {# attachments}}'
          values={{ count: media.length }}
        />
      )),
    !!params.poll && (
      <FormattedMessage
        id='community.scheduled.poll'
        defaultMessage='With a poll'
      />
    ),
  ].filter(Boolean);

  if (parts.length === 0) {
    return null;
  }

  return (
    <div className='community-scheduled__meta'>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && ' · '}
          {part}
        </Fragment>
      ))}
    </div>
  );
};

export const ScheduledStatusItem: React.FC<{
  item: ApiScheduledStatusJSON;
  fetchedAt: number;
}> = ({ item, fetchedAt }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const defaultPrivacy = useAppSelector(
    (state) => state.compose.get('default_privacy') as string,
  );
  const [draft, setDraft] = useState<ReturnType<typeof toScheduleParts>>();
  const [tooSoon, setTooSoon] = useState(false);
  const [saving, setSaving] = useState(false);

  const { id, scheduled_at: scheduledAt, params } = item;
  const visibility = params.visibility ?? defaultPrivacy;
  const overdue = Date.parse(scheduledAt) + OVERDUE < fetchedAt;

  const handleEdit = useCallback(() => {
    setTooSoon(false);
    setDraft(toScheduleParts(Date.parse(scheduledAt)));
  }, [scheduledAt]);

  const handleCancel = useCallback(() => {
    setDraft(undefined);
  }, []);

  const handleChange = useCallback(
    (value: ReturnType<typeof toScheduleParts>) => {
      setTooSoon(false);
      setDraft(value);
    },
    [],
  );

  const save = useCallback(async () => {
    const date = draft && fromScheduleParts(draft);

    if (!date || isTooSoon(date, Date.now())) {
      setTooSoon(true);
      return;
    }

    setSaving(true);
    const result = await dispatch(
      updateScheduledStatus({ id, scheduledAt: date.toISOString() }),
    );
    setSaving(false);

    if (updateScheduledStatus.fulfilled.match(result)) {
      setDraft(undefined);
    } else {
      // 그 사이 게시됐거나 다른 곳에서 지웠을 수 있다.
      void dispatch(fetchScheduledStatuses());
    }
  }, [dispatch, draft, id]);

  const handleSave = useCallback(() => {
    void save();
  }, [save]);

  const handleDelete = useCallback(() => {
    dispatch(
      openModal({
        modalType: 'CONFIRM',
        modalProps: {
          title: intl.formatMessage(messages.deleteTitle),
          message: intl.formatMessage(messages.deleteMessage),
          confirm: intl.formatMessage(messages.deleteConfirm),
          onConfirm: async () => {
            const result = await dispatch(deleteScheduledStatus({ id }));
            if (deleteScheduledStatus.rejected.match(result)) {
              void dispatch(fetchScheduledStatuses());
            }
          },
        },
      }),
    );
  }, [dispatch, id, intl]);

  return (
    <article className='community-scheduled'>
      <div className='community-scheduled__when'>
        <ScheduledTime value={scheduledAt} />
        {' · '}
        {params.community_group_name ? (
          <FormattedMessage
            id='community.groups.only'
            defaultMessage='{name} only'
            values={{ name: params.community_group_name }}
          />
        ) : (
          visibility in messages &&
          intl.formatMessage(messages[visibility as keyof typeof messages])
        )}
      </div>

      {overdue && (
        <div className='community-scheduled__error'>
          <FormattedMessage
            id='community.scheduled.overdue'
            defaultMessage='This could not be posted. The post it replies to or quotes may be gone or hidden from you, or its group may have changed.'
          />
        </div>
      )}

      {params.spoiler_text && (
        <div className='community-scheduled__meta'>
          <FormattedMessage
            id='community.compose.content_warning'
            defaultMessage='Content warning: {text}'
            values={{ text: params.spoiler_text }}
          />
        </div>
      )}

      <EmojiHTML
        className='community-scheduled__text status__content__text translate'
        htmlString={item.content}
      />

      <Meta item={item} />

      {draft && (
        <ScheduleFields
          value={draft}
          onChange={handleChange}
          disabled={saving}
        />
      )}
      {draft && tooSoon && (
        <div className='community-schedule__error' role='alert'>
          <TooSoonMessage />
        </div>
      )}

      <div className='community-scheduled__actions'>
        {draft ? (
          <>
            <button
              type='button'
              className='community-schedule__pill'
              onClick={handleCancel}
              disabled={saving}
            >
              <FormattedMessage
                id='community.scheduled.cancel'
                defaultMessage='Cancel'
              />
            </button>
            <button
              type='button'
              className='community-schedule__pill'
              onClick={handleSave}
              disabled={saving}
            >
              <FormattedMessage
                id='community.scheduled.save'
                defaultMessage='Done'
              />
            </button>
          </>
        ) : (
          <button
            type='button'
            className='community-schedule__pill'
            onClick={handleEdit}
          >
            <FormattedMessage
              id='community.scheduled.change_time'
              defaultMessage='Change time'
            />
          </button>
        )}
        <button
          type='button'
          className='community-schedule__pill community-schedule__pill--danger'
          onClick={handleDelete}
          disabled={saving}
        >
          <FormattedMessage
            id='community.scheduled.delete'
            defaultMessage='Delete'
          />
        </button>
      </div>
    </article>
  );
};
