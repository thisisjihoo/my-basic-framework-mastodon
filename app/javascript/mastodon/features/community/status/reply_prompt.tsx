import { FormattedMessage } from 'react-intl';

import { Avatar } from 'mastodon/components/avatar';
import { useAccount } from 'mastodon/hooks/useAccount';
import { me } from 'mastodon/initial_state';

// 좁은 화면 게시물 상세에서 본문 아래에 놓는 "답글 게시하기" 상자.
// 여기서 바로 쓰지 않고, 누르면 지금의 답글 패널(원글 4줄·스레드 선)이 열린다.
// 오른쪽 "답글" 글자는 버튼 모양일 뿐이고 상자 전체가 버튼 하나다.
export const ReplyPrompt: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const account = useAccount(me);

  if (!account) {
    return null;
  }

  return (
    <button type='button' className='community-reply-prompt' onClick={onClick}>
      <Avatar account={account} size={40} />
      <span className='community-reply-prompt__placeholder'>
        <FormattedMessage
          id='community.status.reply_prompt'
          defaultMessage='Post your reply'
        />
      </span>
      <span className='community-reply-prompt__button' aria-hidden>
        <FormattedMessage
          id='community.status.reply_prompt_button'
          defaultMessage='Reply'
        />
      </span>
    </button>
  );
};
