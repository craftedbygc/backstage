import type {PropTypeConfig_Compound} from '@unseenco/backstage/propTypes'
import memoizeFn from '@unseenco/backstage-shared/utils/memoizeFn'

/** Up to three numbers called x, y or z, which are edited on one row. */
export const isVectorProp = memoizeFn(
  (propConfig: PropTypeConfig_Compound<any>) => {
    const props = Object.entries(propConfig.props)

    return (
      props.length > 0 &&
      props.length <= 3 &&
      props.every(
        ([name, conf]) =>
          conf.type === 'number' && ['x', 'y', 'z'].includes(name),
      )
    )
  },
)
