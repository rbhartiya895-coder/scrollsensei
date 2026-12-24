import { X } from "lucide-react";
import { useId, type ComponentProps, type RefObject } from "react";
import { Button } from "./button";

type DialogProps = Omit<ComponentProps<"dialog">, "title" | "ref"> & {
  title: string;
  dialogRef: RefObject<HTMLDialogElement | null>;
};

export function Dialog({ title, children, dialogRef, ...props }: DialogProps) {
  const titleId = useId();

  return (
    <dialog {...props} ref={dialogRef} aria-labelledby={titleId} className="panel ui-dialog">
      <div className="dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <Button variant="quiet" className="dialog-close" aria-label={`Close ${title.toLowerCase()}`} onClick={() => dialogRef.current?.close()}>
          <X size={21} aria-hidden="true" />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
