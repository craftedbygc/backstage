import React from 'react'
import {ItemSectionWithPreviews} from './ItemSectionWithPreviews'
import {PlaygroundHeader} from './PlaygroundHeader'
import {homeCss} from './homeStyles'
// @ts-ignore
import {version} from '../../../../backstage/studio/package.json'

export const PlaygroundPage = ({
  groups,
}: {
  groups: {[groupName: string]: string[]}
}) => {
  return (
    <div className="pg-home">
      <style>{homeCss}</style>
      <PlaygroundHeader
        version={{
          displayText: version,
        }}
        links={[
          {
            label: 'Docs',
            href: 'https://backstage.unseen.co/docs/',
          },
          {
            label: 'Github',
            href: 'https://github.com/craftedbygc/backstage',
          },
        ]}
      />
      <div className="pg-content">
        <h1 className="pg-title">Playground</h1>
        {Object.entries(groups).map(([groupName, modules]) => (
          <ItemSectionWithPreviews
            key={`group-${groupName}`}
            groupName={groupName}
            modules={modules}
            collapsedByDefault={groupName === 'tests'}
            collapsible={groupName === 'tests'}
          />
        ))}
      </div>
    </div>
  )
}
