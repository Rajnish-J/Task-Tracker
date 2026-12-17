import { useState } from "react";

import { Button, ErrorText } from "~/components/ui/form";
import { SelectField } from "~/components/ui/inputs";
import { TextField } from "~/components/ui/inputs";
import { BottomSheet } from "~/components/ui/overlays";
import { ApiError } from "~/lib/api/client";

export type NameSheetValues = { name: string; description: string; parentId: string | null };

// One sheet for creating or renaming a section, project or column. `parents`
// (sections or the project's section) adds a "Inside" picker; `describe` adds a description.
export function NameSheet({ visible, title, initial, describe, parents, busy, error, onClose, onSubmit }: {
  visible: boolean; title: string; initial?: Partial<NameSheetValues>; describe?: boolean;
  parents?: { value: string; label: string }[]; busy: boolean; error: ApiError | null;
  onClose: () => void; onSubmit: (v: NameSheetValues) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      {visible ? <Form {...{ initial, describe, parents, busy, error, onSubmit }} /> : null}
    </BottomSheet>
  );
}

// Mounted only while the sheet is open, so each opening starts from `initial`.
function Form({ initial, describe, parents, busy, error, onSubmit }: Pick<Parameters<typeof NameSheet>[0], "initial" | "describe" | "parents" | "busy" | "error" | "onSubmit">) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [parentId, setParentId] = useState<string | null>(initial?.parentId ?? null);
  return (
    <>
      <TextField label="Name" value={name} onChangeText={setName} error={error?.fieldErrors.name} maxLength={80} />
      {describe ? <TextField label="Description" value={description} onChangeText={setDescription} multiline maxLength={240} error={error?.fieldErrors.description} /> : null}
      {parents ? (
        <SelectField
          label="Inside"
          value={parentId ?? ""}
          options={[{ value: "", label: "Top level" }, ...parents]}
          onChange={(v) => setParentId(v || null)}
        />
      ) : null}
      {error && !Object.keys(error.fieldErrors).length ? <ErrorText>{error.message}</ErrorText> : null}
      <Button title="Save" busy={busy} onPress={() => onSubmit({ name: name.trim(), description: description.trim(), parentId })} />
    </>
  );
}
