import { JsRequiredFormNotice } from "@/components/ui/js-required-form-notice";
import { RoomSkeleton } from "@/components/ui/room-skeleton";

export default function RootLoading() {
  return (
    <>
      <noscript>
        <div className="relative z-10 mx-auto w-full max-w-3xl px-6 pt-20">
          <JsRequiredFormNotice />
        </div>
      </noscript>
      <RoomSkeleton variant="public" />
    </>
  );
}
