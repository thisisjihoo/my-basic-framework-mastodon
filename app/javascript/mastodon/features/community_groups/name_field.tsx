import { useCallback } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { AxiosError } from 'axios';

const messages = defineMessages({
  name: { id: 'community.groups.name', defaultMessage: 'Group name' },
  placeholder: {
    id: 'community.groups.name_placeholder',
    defaultMessage: 'e.g. Explorers',
  },
});

// 서버(CommunityGroup::NAME_LENGTH)와 같은 값
const MAX_LENGTH = 20;

// 이름을 못 쓰는 이유는 서버가 알려 준다(422). 다른 오류는 null.
export const nameErrorFrom = (error: unknown) => {
  if (error instanceof AxiosError && error.response?.status === 422) {
    return (error.response.data as { error?: string }).error ?? null;
  }
  return null;
};

export const NameField: React.FC<{
  id: string;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}> = ({ id, value, error, onChange }) => {
  const intl = useIntl();

  // 이름에는 공백을 못 쓰므로 치는 대로 지운다.
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value.replace(/\s/g, ''));
    },
    [onChange],
  );

  return (
    <div className='community-groups__name-field'>
      <input
        id={id}
        type='text'
        className='community-groups__field'
        value={value}
        maxLength={MAX_LENGTH}
        autoComplete='off'
        placeholder={intl.formatMessage(messages.placeholder)}
        aria-label={intl.formatMessage(messages.name)}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={handleChange}
      />
      {error && (
        <p id={`${id}-error`} className='community-groups__error' role='alert'>
          {error}
        </p>
      )}
    </div>
  );
};
