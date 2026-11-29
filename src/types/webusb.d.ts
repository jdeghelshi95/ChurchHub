// The parts of WebUSB (Chrome and Edge) the label printer uses. TypeScript's built-in browser types don't include it.
interface USBEndpoint { endpointNumber: number; direction: 'in' | 'out'; type: 'bulk' | 'interrupt' | 'isochronous' }
interface USBAlternateInterface { interfaceClass: number; endpoints: USBEndpoint[] }
interface USBInterface { interfaceNumber: number; alternate: USBAlternateInterface; claimed: boolean }
interface USBConfiguration { configurationValue: number; interfaces: USBInterface[] }
interface USBInTransferResult { data?: DataView; status: 'ok' | 'stall' | 'babble' }
interface USBOutTransferResult { bytesWritten: number; status: 'ok' | 'stall' }
interface USBDevice {
  vendorId: number;
  productId: number;
  productName?: string;
  serialNumber?: string;
  opened: boolean;
  configuration: USBConfiguration | null;
  configurations: USBConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
  forget?(): Promise<void>;
  selectConfiguration(value: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  releaseInterface(n: number): Promise<void>;
  transferIn(endpoint: number, length: number): Promise<USBInTransferResult>;
  transferOut(endpoint: number, data: BufferSource): Promise<USBOutTransferResult>;
}
interface USBConnectionEvent extends Event { device: USBDevice }
interface USB extends EventTarget {
  getDevices(): Promise<USBDevice[]>;
  requestDevice(options: { filters: { vendorId?: number; productId?: number; classCode?: number }[] }): Promise<USBDevice>;
}
interface Navigator { readonly usb?: USB }
