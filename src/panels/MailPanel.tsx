// Christmas Mail (A Very Backstreet Christmas): Santa's Backstreet Mailroom as a panel on the map.
import { useApp } from '../AppContext';
import { Mailroom } from '../components/Mailroom';
import { SheetHead } from '../components/Sheet';
import { XMAS } from '../config';

export function MailPanel() {
  const { close } = useApp();
  return (
    <>
      <SheetHead title="Santa’s Backstreet Mailroom" sub={XMAS.name + ' · ' + XMAS.year} onClose={close} />
      <div className="sh-b">
        <Mailroom onClose={close} onMailbag={() => { location.href = '/christmas/' + XMAS.year; }} />
      </div>
    </>
  );
}
