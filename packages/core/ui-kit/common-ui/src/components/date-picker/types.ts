/** 日期值：按 `valueFormat` 收发的日期字符串 */
export type DatePickerValue = string;

/** DatePicker 组件属性 */
export interface DatePickerProps {
  /** 受控值，日期字符串按 `valueFormat` 解析/输出 */
  modelValue?: DatePickerValue;
  /** 是否禁用 */
  disabled?: boolean;
  /** 触发器展示格式（dayjs 格式） */
  format?: string;
  /** 收发的模型值格式；不传则与 `format` 相同 */
  valueFormat?: string;
  /** 输入框占位符 */
  placeholder?: string;
  /** 是否显示清除按钮 */
  clearable?: boolean;
  /** 不可选日期判定（转成 reka 的 `isDateUnavailable`） */
  disabledDate?: (date: Date) => boolean;
}

/** DatePicker 组件事件 */
export interface DatePickerEmits {
  'update:modelValue': [value: DatePickerValue];
  'change': [value: DatePickerValue];
}
