import { useRef, type ChangeEvent } from 'react';
import { useEditorStore } from '../../store/editorStore.ts';

const ACCEPTED_MEDIA = '.mp4,.webm,.mov,.mp3,.wav,.m4a,.jpg,.jpeg,.png';

export function ImportButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const importFiles = useEditorStore((s) => s.importFiles);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (fileList && fileList.length > 0) {
      void importFiles(Array.from(fileList));
    }
    event.target.value = '';
  };

  return (
    <>
      <button type="button" className="cf-btn" onClick={() => inputRef.current?.click()}>
        Import media
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_MEDIA}
        multiple
        hidden
        onChange={handleChange}
      />
    </>
  );
}
