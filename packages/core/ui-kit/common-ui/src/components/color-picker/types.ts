/** 颜色输出格式（与 reka-ui 的 ColorFormat 子集保持一致） */
export type ColorFormat = 'hex' | 'rgb' | 'hsl';

/** ColorPicker 组件属性 */
export interface ColorPickerProps {
  /** 受控颜色值，支持 `#rgb` / `#rrggbb` / `#rrggbbaa` / `rgb()` / `hsl()` */
  modelValue?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 非受控时的初始颜色值 */
  defaultValue?: string;
  /** 是否显示透明度滑块 */
  showAlpha?: boolean;
  /** 预设色块（十六进制颜色数组） */
  presets?: string[];
  /** 对外输出的颜色格式 */
  format?: ColorFormat;
  /** 十六进制输入框占位符；不传则取全局配置的 placeholder */
  placeholder?: string;
}

/** ColorPicker 组件事件 */
export interface ColorPickerEmits {
  'update:modelValue': [color: string];
  'change': [color: string];
}
