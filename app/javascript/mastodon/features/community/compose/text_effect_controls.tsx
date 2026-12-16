import { useCallback } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import { IconButton } from 'mastodon/components/icon_button';

import type { TextEffect } from './text_effects';
import { TEXT_EFFECTS } from './text_effects';

const messages = defineMessages({
  toggle: {
    id: 'community.compose.text_effects',
    defaultMessage: 'Text effects',
  },
  bold: { id: 'community.compose.effect.bold', defaultMessage: 'Bold' },
  italic: { id: 'community.compose.effect.italic', defaultMessage: 'Italic' },
  underline: {
    id: 'community.compose.effect.underline',
    defaultMessage: 'Underline',
  },
  strike: {
    id: 'community.compose.effect.strike',
    defaultMessage: 'Strikethrough',
  },
  code: { id: 'community.compose.effect.code', defaultMessage: 'Code' },
  quote: { id: 'community.compose.effect.quote', defaultMessage: 'Quote' },
  boldSample: {
    id: 'community.compose.effect.bold_sample',
    defaultMessage: 'bold text',
  },
  italicSample: {
    id: 'community.compose.effect.italic_sample',
    defaultMessage: 'italic text',
  },
  underlineSample: {
    id: 'community.compose.effect.underline_sample',
    defaultMessage: 'underlined text',
  },
  strikeSample: {
    id: 'community.compose.effect.strike_sample',
    defaultMessage: 'struck text',
  },
  codeSample: {
    id: 'community.compose.effect.code_sample',
    defaultMessage: 'code',
  },
  quoteSample: {
    id: 'community.compose.effect.quote_sample',
    defaultMessage: 'quoted text',
  },
});

// 시안의 텍스트 효과 아이콘(A와 밑줄).
const TextEffectIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2'
    strokeLinecap='round'
    strokeLinejoin='round'
    {...props}
  >
    <path d='M5 18L11 5l6 13M7.5 13h7M4 22h16' />
  </svg>
);

export const TextEffectButton: React.FC<{
  active: boolean;
  onClick: () => void;
}> = ({ active, onClick }) => {
  const intl = useIntl();

  return (
    <IconButton
      title={intl.formatMessage(messages.toggle)}
      icon='text-effects'
      iconComponent={TextEffectIcon}
      active={active}
      expanded={active}
      ariaControls='community-text-effects'
      onClick={onClick}
      inverted
    />
  );
};

export const useTextEffectSample = () => {
  const intl = useIntl();
  return (effect: TextEffect) =>
    intl.formatMessage(messages[`${effect}Sample`]);
};

export const TextEffectBar: React.FC<{
  onApply: (effect: TextEffect, sample: string) => void;
}> = ({ onApply }) => {
  const intl = useIntl();
  const sampleOf = useTextEffectSample();

  return (
    <div
      id='community-text-effects'
      className='community-effects'
      role='group'
      aria-label={intl.formatMessage(messages.toggle)}
    >
      {TEXT_EFFECTS.map((effect) => (
        <EffectButton
          key={effect}
          effect={effect}
          label={intl.formatMessage(messages[effect])}
          sample={sampleOf(effect)}
          onApply={onApply}
        />
      ))}
    </div>
  );
};

const EffectButton: React.FC<{
  effect: TextEffect;
  label: string;
  sample: string;
  onApply: (effect: TextEffect, sample: string) => void;
}> = ({ effect, label, sample, onApply }) => {
  const handleClick = useCallback(() => {
    onApply(effect, sample);
  }, [onApply, effect, sample]);

  return (
    <button
      type='button'
      className={classNames(
        'community-effects__button',
        `community-effects__button--${effect}`,
      )}
      // 누르는 순간 글상자의 선택 영역이 풀리지 않게 한다.
      onMouseDown={preventFocusLoss}
      onClick={handleClick}
    >
      {label}
    </button>
  );
};

function preventFocusLoss(event: React.MouseEvent) {
  event.preventDefault();
}
