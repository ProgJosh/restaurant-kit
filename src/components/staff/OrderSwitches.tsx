type Props = { soundReady: boolean; onSound: () => void; accepting?: boolean; onAccepting: (value: boolean) => void };

// The buttons beside the title on the screens that watch for orders. `accepting` is missing until the branch loads.
export default function OrderSwitches({ soundReady, onSound, accepting, onAccepting }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {!soundReady && (
        <button type="button" onClick={onSound} className="min-h-12 cursor-pointer rounded-control bg-yolk px-4 font-bold">Turn on new-order sound</button>
      )}
      {accepting !== undefined && (
        <button type="button" aria-pressed={accepting} onClick={() => onAccepting(!accepting)} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border-[1.5px] border-field bg-paper px-4 font-bold">
          <span aria-hidden="true" className={`relative block h-6 w-10 rounded-full ${accepting ? 'bg-leaf-2' : 'bg-field'}`}>
            <span className={`absolute top-[3px] size-[18px] rounded-full bg-white ${accepting ? 'left-[19px]' : 'left-[3px]'}`} />
          </span>
          {accepting ? 'Taking online orders' : 'Online orders are off'}
        </button>
      )}
    </div>
  );
}
