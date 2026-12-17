import type { ApiMediaAttachmentJSON } from './media_attachments';
import type { StatusVisibility } from './statuses';

// 서버의 REST::ScheduledStatusSerializer
export interface ApiScheduledStatusJSON {
  id: string;
  scheduled_at: string;
  content: string;
  params: {
    text: string | null;
    spoiler_text: string | null;
    visibility: StatusVisibility | null;
    in_reply_to_id: string | number | null;
    quoted_status_id: string | null;
    community_group_name: string | null;
    poll: unknown;
  };
  media_attachments: ApiMediaAttachmentJSON[];
}
