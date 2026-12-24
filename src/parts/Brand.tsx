import icon from '../assets/lumenar-icon.svg'
import star from '../assets/lumenar-star-flat.svg'
import star3d from '../assets/lumenar-star-3d.webp'
import wordmark from '../assets/lumenar-wordmark-black.svg'
import { cx } from '../ui/cx'

export const Star = ({ size = 20 }: { size?: number }) => <img src={icon} width={size} height={size} alt="" className="rounded-[5px]" />
export const Star3D = ({ className }: { className?: string }) => <img src={star3d} alt="" className={className} />
export const Wordmark = ({ height = 12 }: { height?: number }) => <img src={wordmark} height={height} style={{ height }} alt="Lumenar" className="in-data-[theme=dark]:invert" />
/** The logo's own outline in the current text colour. It stands for an agent, never for a person or a button. */
export const StarShape = ({ size = 16, className }: { size?: number; className?: string }) => (
  <span aria-hidden className={cx('inline-block shrink-0 bg-current', className)} style={{ width: size, height: size, mask: `url("${star}") center / 112% no-repeat` }} />
)
