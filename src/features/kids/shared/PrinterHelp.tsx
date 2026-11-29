import { ChevronDownIcon, PrinterIcon } from '@/components/ui/icons';
import { cardClass } from '@/components/ui/Card';
import { cn } from '@/lib/cn';

/** Setup steps for a Brother QL label printer (QL-600 and similar), where most printing problems start. */
export function PrinterHelp({ open }: { open?: boolean }) {
  const steps: [string, React.ReactNode][] = [
    ['On a Mac that can’t find the printer', <>Skip the driver. In Chrome or Edge, open <b>Kids › Check-in › Print station</b> and tap <b>Connect the label printer</b>. Church Hub then talks to the QL-600 over USB itself, reads which roll is loaded, and prints labels with no print window. The desk and the kiosk can connect a printer the same way, with the printer button at the top of the station.</>],
    ['On a Windows PC', <>Windows keeps the printer for Brother’s driver, so pick one way. <b>Through the driver:</b> install Brother’s driver and follow the steps below; labels open in the print window. <b>Straight to the printer:</b> download <b>Zadig</b> from zadig.akeo.ie, choose Options › List All Devices, pick the <b>QL-600</b>, choose <b>WinUSB</b> and click Replace Driver. Then connect the printer in Chrome or Edge as on a Mac. Brother’s own apps won’t see the printer after that.</>],
    ['On an iPhone or iPad', <>Apple doesn’t let any app or browser reach a USB printer, so an iPhone or iPad can’t print to the QL-600. Use them for the kiosk, the desk and pickup: their labels print at the print station on a computer plugged into the printer. An Android tablet in Chrome can connect the printer through a USB-C or OTG adapter.</>],
    ['Turn off Editor Lite', <>If the green <b>Editor Lite</b> light on the printer is on, press and hold the Editor Lite button until the light goes off. While it’s on, the computer sees the printer as a USB drive, not a printer, and nothing prints.</>],
    ['Use a computer, plugged in by USB', <>The QL-600 connects by USB only. Run the print station on a Windows or Mac computer plugged into it. Phones and iPads can’t print to it, so leave the kiosk set to send labels to the print station.</>],
    ['Install Brother’s driver', <>Download the <b>QL-600 printer driver</b> from Brother’s support site for your computer, and install it. Don’t use a generic or AirPrint driver.</>],
    ['Match the label size', <>In the printer’s settings on the computer (Printing Preferences on Windows, the print dialog’s paper size on Mac), set the paper size to the roll that’s loaded, like <b>62mm x 100mm</b> (labels print sideways on the 62 mm roll) or <b>29mm x 90mm</b>. Choose the same roll under <b>Label size</b> on the Rooms and labels page. If the sizes don’t match, the red light blinks and nothing prints.</>],
    ['Check the print window once', <>Print a test label. In the print window choose <b>Brother QL-600</b>, set Margins to <b>None</b> and Scale to <b>100</b> (or Default), and untick Headers and footers. Leave the orientation as Portrait: Church Hub already turns each label to run along the tape.</>],
    ['Print without clicking', <>Make the QL-600 the computer’s default printer, then start Chrome with kiosk printing turned on: add <b>--kiosk-printing</b> to the end of the Chrome shortcut’s Target (Windows), or open Chrome from Terminal with that option (Mac). Labels then print with no window to click.</>],
  ];
  return (
    <details open={open} className={cn(cardClass, 'group p-4 sm:p-6')}>
      <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <span className="grid size-10 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"><PrinterIcon className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Brother QL-600 not printing?</span>
          <span className="text-sm text-gray-500">Checks that fix almost every label printer problem.</span>
        </span>
        <ChevronDownIcon className="size-5 text-gray-400 transition group-open:rotate-180" />
      </summary>
      <ol className="mt-4 grid gap-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span className="grid size-7 place-items-center rounded-full bg-accent-600 text-sm font-semibold text-white">{i + 1}</span>
            <div><p className="font-medium">{title}</p><p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300">{text}</p></div>
          </li>
        ))}
      </ol>
    </details>
  );
}
