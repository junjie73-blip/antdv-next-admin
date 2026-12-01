export interface TimePickerProps {
  /** 是否显示清除按钮 */
  clearable?: boolean;
  disabled?: boolean;
  /** dayjs 格式，默认 HH:mm:ss */
  format?: string;
  /** 24 小时制 / 12 小时制分段输入 */
  hour12?: boolean;
  /** 'HH:mm:ss' 字符串 */
  modelValue?: string;
  placeholder?: string;
}

export type TimePickerEmits = {
  change: [value: string];
  'update:modelValue': [value: string];
};
