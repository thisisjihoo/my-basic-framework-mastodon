// 시안(docs/design/Main.dc.html)의 채팅 아이콘
const paths = {
  back: <path d='M19 12H5M11 6l-6 6 6 6' />,
  newChat: (
    <path d='M20 12a8 7 0 01-8 7l-6 2 1-4a7 7 0 01-3-5 8 7 0 0116 0zM12 9v6M9 12h6' />
  ),
  more: (
    <>
      <circle cx='5' cy='12' r='1' />
      <circle cx='12' cy='12' r='1' />
      <circle cx='19' cy='12' r='1' />
    </>
  ),
  send: <path d='M4 4l17 8-17 8 3-8zM7 12h14' />,
  search: (
    <>
      <circle cx='11' cy='11' r='7' />
      <path d='M16 16l5 5' />
    </>
  ),
  group: (
    <>
      <circle cx='9' cy='8' r='3.5' />
      <path d='M2 20c1-5 12-5 14 0M17 5a3.5 3.5 0 010 7M18 14c3 .5 4 3 4 6' />
    </>
  ),
  chevron: <path d='M9 6l6 6-6 6' />,
  check: <path d='M6 12l4 4 8-8' />,
  leave: <path d='M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10' />,
} as const;

export const ChatIcon: React.FC<{ name: keyof typeof paths }> = ({ name }) => (
  <svg viewBox='0 0 24 24' aria-hidden='true' className='community-chat__icon'>
    {paths[name]}
  </svg>
);
