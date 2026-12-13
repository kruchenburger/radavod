import { Button, Modal } from "@mantine/core";
import { lazy, Suspense, useState } from "react";
import { useLanguage } from "../app/language";
const Screen = lazy(() => import("./journey-screen"));
export type Selection = { person?: string; branch?: string | null | undefined };
export function JourneyButton(props: Selection) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        {t("journey.title")}
      </Button>
      {open && (
        <Modal
          opened
          fullScreen
          title={t("journey.title")}
          closeButtonProps={{ "aria-label": t("journey.close") }}
          onClose={() => setOpen(false)}
        >
          <Suspense fallback={<p role="status">{t("page.loading")}</p>}>
            <Screen {...props} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
