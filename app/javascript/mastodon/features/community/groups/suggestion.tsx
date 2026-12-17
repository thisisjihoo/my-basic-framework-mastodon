import { FormattedMessage } from 'react-intl';

import { GroupIcon } from './group_badge';

// '@' 추천 목록의 그룹 한 줄(시안 GroupSuggest)
export const GroupSuggestion: React.FC<{ name: string }> = ({ name }) => (
  <div className='community-group-suggestion'>
    <span className='community-group-avatar'>
      <GroupIcon />
    </span>
    <span className='community-group-suggestion__text'>
      <b>@{name}</b>
      <span>
        <FormattedMessage
          id='community.groups.suggestion_hint'
          defaultMessage='Group · recipients are hidden'
        />
      </span>
    </span>
    <span className='community-group-badge'>
      <FormattedMessage id='community.groups.group' defaultMessage='Group' />
    </span>
  </div>
);
