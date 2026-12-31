import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Image, View } from 'react-native';
import { Chip, Text } from 'react-native-paper';

import { FieldMessage } from '@/components/FieldMessage';
import { AppMessage } from '@/components/AppMessage';
import { DateField } from '@/components/DateField';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useStyles } from '@/theme/useAppTheme';

import type { SaveExpenseInput } from '../api';
import { categoryIcon, categoryLabel, EXPENSE_CATEGORIES } from '../categories';
import { pickReceipt, type PickedPhoto } from '../receipts';
import { expenseFormSchema, type ExpenseFormValues } from '../schemas';

type Props = {
  month: string;
  defaults: ExpenseFormValues;
  /** Storage path and viewable URL of the photo already saved with this expense. */
  existingReceipt?: { path: string; url: string | null } | null;
  onSubmit: (input: SaveExpenseInput) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
  /** True after the photo upload failed: offer to save without it. */
  uploadFailed?: boolean;
  submitLabel?: string;
};

/** Add or edit an expense on one screen: category, amount, date, note and an optional receipt. */
export function ExpenseForm({
  month,
  defaults,
  existingReceipt,
  onSubmit,
  submitting,
  serverError,
  uploadFailed,
  submitLabel = 'Save expense',
}: Props) {
  const schema = useMemo(() => expenseFormSchema(month), [month]);
  const { control, handleSubmit: submitForm } = useForm<ExpenseFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const handleSubmit = useFormSubmit(submitForm);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [keepExisting, setKeepExisting] = useState(!!existingReceipt);
  const s = useStyles((t) => ({
    label: {
      ...t.tokens.type.body,
      color: t.tokens.colors.text,
      marginBottom: t.tokens.spacing.sm,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: t.tokens.spacing.sm,
      marginBottom: t.tokens.spacing.sm,
    },
    chip: { minHeight: t.tokens.touch.min, justifyContent: 'center' },
    photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
    preview: {
      width: t.tokens.size.receiptPreview,
      height: t.tokens.size.receiptPreview,
      borderRadius: t.tokens.radius.input,
      marginVertical: t.tokens.spacing.sm,
    },
    section: { marginVertical: t.tokens.spacing.sm },
  }));

  const previewUri = photo?.uri ?? (keepExisting ? (existingReceipt?.url ?? null) : null);
  const hasPhoto = !!photo || (keepExisting && !!existingReceipt);

  const submit = (withPhoto: boolean) =>
    void handleSubmit((values) =>
      onSubmit({
        values,
        photo: withPhoto ? photo : null,
        keptPath: withPhoto && photo ? null : keepExisting ? (existingReceipt?.path ?? null) : null,
      }),
    )();

  const choose = async (source: 'camera' | 'library') => {
    const picked = await pickReceipt(source);
    if (picked) setPhoto(picked);
  };

  return (
    <View>
      <Text style={s.label}>Category</Text>
      <Controller
        control={control}
        name="category"
        render={({ field: { value, onChange }, fieldState: { error } }) => (
          <View>
            <View style={s.chips} accessibilityRole="radiogroup">
              {EXPENSE_CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  icon={categoryIcon(c)}
                  selected={value === c}
                  showSelectedOverlay
                  onPress={() => onChange(c)}
                  style={s.chip}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: value === c }}
                  testID={`category-${c}`}
                >
                  {categoryLabel(c)}
                </Chip>
              ))}
            </View>
            <FieldMessage error={error?.message} testID="error-category" />
          </View>
        )}
      />
      <FormField
        control={control}
        name="amount"
        label="Amount"
        prefix="₹"
        keyboardType="decimal-pad"
        maxLength={15}
      />
      <DateField
        control={control}
        name="date"
        label="Date"
        month={month}
        hint="Pick a day in the selected month."
      />
      <FormField
        control={control}
        name="note"
        label="Note"
        hint="Required for Other. Optional otherwise."
        maxLength={500}
      />

      <View style={s.section}>
        <Text style={s.label}>Receipt photo (optional)</Text>
        {previewUri ? (
          <Image
            source={{ uri: previewUri }}
            style={s.preview}
            resizeMode="contain"
            accessibilityLabel="Receipt photo"
            testID="receipt-preview"
          />
        ) : null}
        <View style={s.photoRow}>
          <OutlinedButton icon="camera" onPress={() => void choose('camera')} testID="take-photo">
            {hasPhoto ? 'Retake' : 'Take photo'}
          </OutlinedButton>
          <OutlinedButton icon="image" onPress={() => void choose('library')} testID="choose-photo">
            Choose photo
          </OutlinedButton>
          {hasPhoto ? (
            <OutlinedButton
              icon="close"
              onPress={() => {
                setPhoto(null);
                setKeepExisting(false);
              }}
              testID="remove-photo"
            >
              Remove photo
            </OutlinedButton>
          ) : null}
        </View>
      </View>

      <AppMessage type="error" text={serverError} testID="server-error" />
      <PrimaryButton
        onPress={() => submit(true)}
        loading={submitting}
        disabled={submitting}
        testID="save"
      >
        {submitLabel}
      </PrimaryButton>
      {uploadFailed && photo ? (
        <OutlinedButton
          onPress={() => submit(false)}
          disabled={submitting}
          testID="save-without-photo"
        >
          Save without photo
        </OutlinedButton>
      ) : null}
    </View>
  );
}
