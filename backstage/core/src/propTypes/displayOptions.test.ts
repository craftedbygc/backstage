import {types} from '@unseenco/backstage'

describe('display options', () => {
  it('number: degrees keeps the value in radians', () => {
    const conf = types.number(Math.PI, {display: 'degrees'})
    expect(conf.display).toBe('degrees')
    expect(conf.default).toBe(Math.PI)
    expect(() => types.number(0, {display: 'turns' as never})).toThrow(
      /opts\.display/,
    )
  })

  it('compound: groups are kept beside the props', () => {
    const groups = [{label: 'Coat', props: ['b'], collapsed: true}]
    const conf = types.compound({a: 1, b: 2}, {groups})
    expect(conf.groups).toEqual(groups)
    expect(conf.default).toEqual({a: 1, b: 2})
  })

  it('compound: groups must list props once each', () => {
    const make = (groups: any) => () => types.compound({a: 1}, {groups})
    expect(make([{label: 'X', props: ['nope']}])).toThrow(/"nope"/)
    expect(
      make([
        {label: 'X', props: ['a']},
        {label: 'Y', props: ['a']},
      ]),
    ).toThrow(/more than one group/)
    expect(make([{props: ['a']}])).toThrow(/label/)
  })
})
