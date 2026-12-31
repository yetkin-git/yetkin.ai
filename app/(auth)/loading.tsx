import { AuthPageSkeleton } from "@/components/auth/auth-page-skeleton";
import { JsRequiredFormNotice } from "@/components/ui/js-required-form-notice";

export default function AuthLoading() {
  return (
    <>
      <div className="mx-auto w-full max-w-md px-4 pt-4">
        <JsRequiredFormNotice />
      </div>
      <AuthPageSkeleton />
    </>
  );
}
