import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ScrollView } from 'react-native';
import { z } from 'zod';
import { Dialog, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useStyles } from '@/theme/useAppTheme';

import type { ApartmentDetail, DirectoryUser } from '../directory';
import {
  addUserSchema,
  ROLE_LABELS,
  userEditSchema,
  type AddUserValues,
  type PlatformRole,
  type UserEditValues,
} from '../schemas';
import { ChoiceList } from './ChoiceList';

/** "Owner · A-1", "Tenant · A-1", "Block admin · A", "Apartment admin". */
export function roleLabel(r: DirectoryUser['roles'][number]): string {
  const label =
    r.role === 'tenant' ? 'Tenant' : r.role === 'secretary' ? 'Secretary' : ROLE_LABELS[r.role];
  const where =
    r.role === 'owner' || r.role === 'tenant'
      ? r.flat_number
      : r.role === 'apartment_admin'
        ? null
        : r.block_name;
  return where ? `${label} · ${where}` : label;
}

/** "+919876543210" -> "9876543210" for the edit form. */
export function localMobile(mobile: string | null): string {
  return mobile ? mobile.replace(/^\+91/, '') : '';
}

function useDialogStyles() {
  return useStyles((t) => ({
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
    scroll: { maxHeight: t.tokens.size.dialogList },
  }));
}

type SubmitProps<V> = {
  onCancel: () => void;
  onSubmit: (values: V) => Promise<void>;
  submitting: boolean;
  serverError: string | null;
};

// ---------------------------------------------------------------------------
// Edit name, mobile and email
// ---------------------------------------------------------------------------
export function UserEditDialog({
  user,
  onCancel,
  onSubmit,
  submitting,
  serverError,
}: { user: DirectoryUser } & SubmitProps<UserEditValues>) {
  const s = useDialogStyles();
  const isOwner = user.roles.some((r) => r.role === 'owner');
  const { control, handleSubmit } = useForm<UserEditValues>({
    // Only owners have a name and mobile (kept on their flats); others edit email only.
    resolver: zodResolver(
      isOwner ? userEditSchema : userEditSchema.extend({ name: z.string(), mobile: z.string() }),
    ),
    defaultValues: { name: user.name ?? '', mobile: localMobile(user.mobile), email: user.email },
  });
  return (
    <>
      <Dialog.Title>Edit {user.name ?? user.email}</Dialog.Title>
      <Dialog.Content>
        {isOwner ? (
          <>
            <FormField
              control={control}
              name="name"
              label="Name"
              maxLength={100}
              testID="edit-name"
            />
            <FormField
              control={control}
              name="mobile"
              label="Mobile number (optional)"
              keyboardType="number-pad"
              maxLength={10}
              testID="edit-mobile"
            />
          </>
        ) : (
          <Text style={s.body}>
            Name and mobile are kept on owned flats. This person owns none.
          </Text>
        )}
        <FormField
          control={control}
          name="email"
          label="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          maxLength={254}
          testID="edit-email"
        />
        <AppMessage type="error" text={serverError} testID="edit-error" />
      </Dialog.Content>
      <Dialog.Actions>
        <DialogButton onPress={onCancel}>Cancel</DialogButton>
        <DialogButton
          onPress={() => void handleSubmit(onSubmit)()}
          loading={submitting}
          disabled={submitting}
          testID="edit-save"
        >
          Save
        </DialogButton>
      </Dialog.Actions>
    </>
  );
}

// ---------------------------------------------------------------------------
// Add a user (invitation)
// ---------------------------------------------------------------------------
export function AddUserDialog({
  detail,
  onCancel,
  onSubmit,
  submitting,
  serverError,
}: { detail: ApartmentDetail } & SubmitProps<AddUserValues>) {
  const s = useDialogStyles();
  const { control, handleSubmit, setValue, formState } = useForm<AddUserValues>({
    resolver: zodResolver(addUserSchema),
    defaultValues: { email: '', role: 'owner', blockId: '', flatId: '' },
  });
  const role = useWatch({ control, name: 'role' });
  const blockId = useWatch({ control, name: 'blockId' });
  const flatId = useWatch({ control, name: 'flatId' });
  const choiceError = formState.errors.flatId?.message ?? formState.errors.blockId?.message ?? null;

  return (
    <>
      <Dialog.Title>Add a user</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled">
          <FormField
            control={control}
            name="email"
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            maxLength={254}
            testID="add-email"
          />
          <Text style={s.body}>Role</Text>
          <ChoiceList
            value={role}
            onChange={(v) => setValue('role', v as PlatformRole)}
            choices={(Object.keys(ROLE_LABELS) as PlatformRole[]).map((r) => ({
              value: r,
              label: ROLE_LABELS[r],
            }))}
            testID="add-role"
          />
          {role === 'owner' ? (
            <>
              <Text style={s.body}>Flat</Text>
              <ChoiceList
                value={flatId}
                onChange={(v) => setValue('flatId', v, { shouldValidate: formState.isSubmitted })}
                choices={detail.flats.map((f) => ({
                  value: f.id,
                  label: `${f.block_name} · ${f.flat_number}`,
                }))}
                testID="add-flat"
              />
            </>
          ) : null}
          {role === 'block_admin' ? (
            <>
              <Text style={s.body}>Block</Text>
              <ChoiceList
                value={blockId}
                onChange={(v) => setValue('blockId', v, { shouldValidate: formState.isSubmitted })}
                choices={detail.blocks.map((b) => ({ value: b.id, label: b.name }))}
                testID="add-block"
              />
            </>
          ) : null}
          <AppMessage type="error" text={choiceError ?? serverError} testID="add-error" />
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <DialogButton onPress={onCancel}>Cancel</DialogButton>
        <DialogButton
          onPress={() => void handleSubmit(onSubmit)()}
          loading={submitting}
          disabled={submitting}
          testID="add-save"
        >
          Send invitation
        </DialogButton>
      </Dialog.Actions>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pick one option (move to flat, new admin, new role) and confirm
// ---------------------------------------------------------------------------
export function PickDialog({
  title,
  body,
  choices,
  confirmLabel,
  onCancel,
  onConfirm,
  submitting,
  serverError,
  testID,
}: {
  title: string;
  body?: string;
  choices: { value: string; label: string }[];
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (value: string) => Promise<void>;
  submitting: boolean;
  serverError: string | null;
  testID: string;
}) {
  const s = useDialogStyles();
  const [value, setValue] = useState('');
  const [missing, setMissing] = useState(false);
  return (
    <>
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView style={s.scroll}>
          {body ? <Text style={s.body}>{body}</Text> : null}
          {choices.length === 0 ? (
            <Text style={s.body} testID={`${testID}-none`}>
              There is no one to choose.
            </Text>
          ) : (
            <ChoiceList
              value={value}
              onChange={(v) => {
                setValue(v);
                setMissing(false);
              }}
              choices={choices}
              testID={testID}
            />
          )}
          <AppMessage
            type="error"
            text={missing ? 'Choose one option.' : serverError}
            testID={`${testID}-error`}
          />
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <DialogButton onPress={onCancel}>Cancel</DialogButton>
        <DialogButton
          onPress={() => (value ? void onConfirm(value) : setMissing(true))}
          loading={submitting}
          disabled={submitting || choices.length === 0}
          testID={`${testID}-confirm`}
        >
          {confirmLabel}
        </DialogButton>
      </Dialog.Actions>
    </>
  );
}
