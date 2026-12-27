import { Image, View } from 'react-native';
import { Text } from 'react-native-paper';

import { OutlinedButton } from '@/components/OutlinedButton';
import { pickPhoto, type PickedPhoto } from '@/lib/photos';
import { useStyles } from '@/theme/useAppTheme';

type Props = {
  label: string;
  /** Uri to preview: a newly picked photo or the signed URL of the stored one. */
  previewUri: string | null;
  onPicked: (photo: PickedPhoto) => void;
  onRemove?: () => void;
  testID?: string;
};

/** Pick from the library (works in every browser) or the camera, with a preview and Remove. */
export function PhotoPicker({ label, previewUri, onPicked, onRemove, testID = 'photo' }: Props) {
  const s = useStyles((t) => ({
    label: {
      ...t.tokens.type.body,
      color: t.tokens.colors.text,
      marginBottom: t.tokens.spacing.sm,
    },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
    preview: {
      width: t.tokens.size.receiptPreview,
      height: t.tokens.size.receiptPreview,
      borderRadius: t.tokens.radius.input,
      marginVertical: t.tokens.spacing.sm,
    },
    section: { marginVertical: t.tokens.spacing.sm },
  }));

  const choose = async (source: 'camera' | 'library') => {
    const picked = await pickPhoto(source);
    if (picked) onPicked(picked);
  };

  return (
    <View style={s.section}>
      <Text style={s.label}>{label}</Text>
      {previewUri ? (
        <Image
          source={{ uri: previewUri }}
          style={s.preview}
          resizeMode="contain"
          accessibilityLabel={label}
          testID={`${testID}-preview`}
        />
      ) : null}
      <View style={s.row}>
        <OutlinedButton
          icon="image"
          onPress={() => void choose('library')}
          testID={`${testID}-choose`}
        >
          {previewUri ? 'Change image' : 'Choose image'}
        </OutlinedButton>
        <OutlinedButton
          icon="camera"
          onPress={() => void choose('camera')}
          testID={`${testID}-camera`}
        >
          Take photo
        </OutlinedButton>
        {previewUri && onRemove ? (
          <OutlinedButton icon="close" onPress={onRemove} testID={`${testID}-remove`}>
            Remove
          </OutlinedButton>
        ) : null}
      </View>
    </View>
  );
}
