/** 范围日期值：`[开始, 结束]`，未选择时为空数组 */
export type RangePickerValue = [string, string] | [];

/** RangePicker 组件属性 */
export interface RangePickerProps {
  /** 受控值，日期字符串按 `valueFormat` 解析/输出 */
  modelValue?: RangePickerValue;
  /** 是否禁用 */
  disabled?: boolean;
  /** 触发器展示格式（dayjs 格式） */
  format?: string;
  /** 收发的模型值格式；不传则与 `format` 相同 */
  valueFormat?: string;
  /** 两个输入框的占位符 */
  placeholder?: [string, string];
  /** 是否显示清除按钮 */
  clearable?: boolean;
  /** 不可选日期判定（转成 reka 的 `isDateUnavailable`） */
  disabledDate?: (date: Date) => boolean;
  /** 是否显示官网示例中的快捷区间栏，默认显示 */
  showQuickOptions?: boolean;
}

/** RangePicker 组件事件 */
export interface RangePickerEmits {
  'update:modelValue': [value: RangePickerValue];
  'change': [value: RangePickerValue];
}
