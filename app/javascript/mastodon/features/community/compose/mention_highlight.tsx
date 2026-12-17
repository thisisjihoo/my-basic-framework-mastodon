import { useEffect, useMemo, useRef } from 'react';

import { useAppSelector } from 'mastodon/store';

import { selectComposeGroup } from '../groups/compose_group_selector';

import { splitMentions } from './mention_segments';

// 쓰는 중인 글에서 사람과 그룹을 부른 부분에 색을 넣는다.
// 입력칸은 글자 일부만 색을 바꿀 수 없어서, 같은 글을 같은 모양으로 위에 겹쳐 그리고
// 입력칸의 글자는 투명하게 한다(community_layout.scss). 부른 사람이 없으면 겹치지 않는다.
export const MentionHighlight: React.FC<{
  text: string;
  textarea: HTMLTextAreaElement | null;
}> = ({ text, textarea }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const accountIds = useAppSelector((state) => state.accounts_map);
  const groups = useAppSelector((state) => state.communityGroups.items);
  const boundGroup = useAppSelector(selectComposeGroup);

  const segments = useMemo(() => {
    const known = [
      ...(groups ?? []),
      ...(boundGroup?.name
        ? [{ id: boundGroup.id, name: boundGroup.name }]
        : []),
    ];
    return splitMentions(text, known, (username) => !!accountIds[username]);
  }, [text, groups, boundGroup, accountIds]);

  // 긴 글은 입력칸 안에서 스크롤되므로 위치를 맞춘다.
  useEffect(() => {
    const syncScroll = () => {
      if (layerRef.current && textarea) {
        layerRef.current.scrollTop = textarea.scrollTop;
      }
    };
    syncScroll();

    textarea?.addEventListener('scroll', syncScroll);
    return () => {
      textarea?.removeEventListener('scroll', syncScroll);
    };
  }, [textarea, segments]);

  if (!segments) {
    return null;
  }

  return (
    <div
      ref={layerRef}
      className='autosuggest-textarea__textarea community-mention-highlight'
      dir='auto'
      lang={textarea?.lang}
      aria-hidden='true'
    >
      {segments.map(({ text: part, mention }, index) =>
        mention ? <mark key={index}>{part}</mark> : part,
      )}
      {/* 마지막 줄바꿈 뒤의 빈 줄도 입력칸과 같은 높이를 차지하게 한다 */}
      {'\u200b'}
    </div>
  );
};
