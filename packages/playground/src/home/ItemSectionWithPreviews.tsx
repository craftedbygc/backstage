import React from 'react'

export const ItemSectionWithPreviews = (props: {
  groupName: string
  modules: string[]
  collapsedByDefault: boolean
  collapsible: boolean
}) => {
  const {groupName, modules, collapsedByDefault, collapsible} = props

  const [collapsed, setCollapsed] = React.useState(
    collapsible && collapsedByDefault,
  )

  const toggleCollapse = () => {
    if (!collapsible) return
    setCollapsed(!collapsed)
  }

  return (
    <section>
      <h3
        className="pg-section-header"
        data-collapsible={collapsible ? '' : undefined}
        onClick={toggleCollapse}
      >
        {groupName}
      </h3>

      {!collapsed && (
        <div className="pg-items">
          {modules.map((moduleName) => {
            const href = `${
              (import.meta as ImportMeta & {env?: {BASE_URL?: string}}).env
                ?.BASE_URL ?? '/'
            }${groupName}/${moduleName}/`
            return (
              <div key={`li-${moduleName}`}>
                <a className="pg-item" href={href}>
                  <div className="pg-item-desc">
                    <h3>{moduleName}</h3>
                  </div>
                </a>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
