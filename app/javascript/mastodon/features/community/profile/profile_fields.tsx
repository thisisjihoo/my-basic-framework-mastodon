import { useMemo } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { CustomEmojiProvider } from '@/mastodon/components/emoji/context';
import { EmojiHTML } from '@/mastodon/components/emoji/html';
import { Icon } from '@/mastodon/components/icon';
import { useElementHandledLink } from '@/mastodon/components/status/handled_link';
import { useFieldHtml } from '@/mastodon/features/account_timeline/hooks/useFieldHtml';
import { cleanExtraEmojis } from '@/mastodon/features/emoji/normalize';
import { useAccount } from '@/mastodon/hooks/useAccount';
import type { OnElementHandler } from '@/mastodon/utils/html';
import CheckIcon from '@/material-icons/400-24px/check.svg?react';

const messages = defineMessages({
  verified: {
    id: 'account.link_verified_on',
    defaultMessage: 'Ownership of this link was checked on {date}',
  },
});

const dateFormatOptions: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

// 프로필 추가 항목(시안 Profile): 2열, 긴 값은 줄을 바꿔 모두 보여 준다.
export const ProfileFields: React.FC<{ accountId: string }> = ({
  accountId,
}) => {
  const intl = useIntl();
  const account = useAccount(accountId);
  const emojis = useMemo(
    () => cleanExtraEmojis(account?.emojis),
    [account?.emojis],
  );
  const { onElement } = useElementHandledLink({ hashtagAccountId: accountId });

  if (!account || account.fields.size === 0) {
    return null;
  }

  const shortcodes = Object.keys(emojis ?? {});
  const hasCustomEmoji = (text?: string | null) =>
    shortcodes.some((code) => text?.includes(`:${code}:`));

  return (
    <CustomEmojiProvider emojis={emojis}>
      <dl className='community-profile__fields'>
        {account.fields.map((field, index) => (
          <div key={index} className='community-profile__field'>
            <dt>
              <FieldHTML
                html={field.name_emojified}
                hasCustomEmoji={hasCustomEmoji(field.name)}
                onElement={onElement}
              />
            </dt>
            <dd>
              <FieldHTML
                html={field.value_emojified}
                hasCustomEmoji={hasCustomEmoji(field.value_plain)}
                onElement={onElement}
              />
              {field.verified_at && (
                <Icon
                  id='verified'
                  icon={CheckIcon}
                  className='community-profile__verified'
                  aria-label={intl.formatMessage(messages.verified, {
                    date: intl.formatDate(field.verified_at, dateFormatOptions),
                  })}
                />
              )}
            </dd>
          </div>
        ))}
      </dl>
    </CustomEmojiProvider>
  );
};

const FieldHTML: React.FC<{
  html: string;
  hasCustomEmoji: boolean;
  onElement: OnElementHandler;
}> = ({ html, hasCustomEmoji, onElement }) => {
  const handleElement = useFieldHtml(hasCustomEmoji, onElement);

  return (
    <EmojiHTML
      as='span'
      className='translate'
      htmlString={html}
      onElement={handleElement}
    />
  );
};
