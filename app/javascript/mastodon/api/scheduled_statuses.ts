import { apiRequestDelete, apiRequestGet, apiRequestPut } from 'mastodon/api';
import type { ApiScheduledStatusJSON } from 'mastodon/api_types/scheduled_statuses';

const PAGE_SIZE = 40; // 서버가 한 번에 주는 최대 개수

// 서버는 만든 순서로 나눠 준다. 화면은 게시될 시각 순서라서 전부(최대 300개) 받아야 한다.
export const apiGetScheduledStatuses = async () => {
  const items: ApiScheduledStatusJSON[] = [];
  let page: ApiScheduledStatusJSON[];

  do {
    page = await apiRequestGet<ApiScheduledStatusJSON[]>(
      'v1/scheduled_statuses',
      { limit: PAGE_SIZE, max_id: items.at(-1)?.id },
    );
    items.push(...page);
  } while (page.length === PAGE_SIZE);

  return items;
};

export const apiUpdateScheduledStatus = (id: string, scheduledAt: string) =>
  apiRequestPut<ApiScheduledStatusJSON>(`v1/scheduled_statuses/${id}`, {
    scheduled_at: scheduledAt,
  });

export const apiDeleteScheduledStatus = (id: string) =>
  apiRequestDelete(`v1/scheduled_statuses/${id}`);
