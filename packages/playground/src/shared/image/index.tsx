import {getProject, types} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import React, {useEffect, useState} from 'react'
import ReactDom from 'react-dom/client'

const project = getProject('Image type playground', {
  assets: {
    baseUrl: '/',
  },
})
studio.initialize()
const sheet = project.sheet('Image type')

const wrapperStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
}

const ImageTypeExample: React.FC<{}> = (props) => {
  const [imageUrl, setImageUrl] = useState<string>()

  useEffect(() => {
    const object = sheet.object('image', {
      image: types.image('', {
        label: 'texture',
      }),
      image2: types.image('', {
        label: 'another texture',
      }),
      // audio: types.__genericAsset(''),
      something: 'asdf',
      color: types.rgba(),
    })
    object.onValuesChange(({image}) => {
      setImageUrl(project.getAssetUrl(image))
    })

    return () => {
      sheet.detachObject('canvas')
    }
  }, [])

  return (
    <div
      style={wrapperStyle}
      onClick={() => {
        if (sheet.sequence.position === 0) {
          sheet.sequence.position = 0
          void sheet.sequence.play()
        } else {
          sheet.sequence.position = 0
        }
      }}
    >
      <img src={imageUrl} />
    </div>
  )
}

project.ready
  .then(() => {
    ReactDom.createRoot(document.getElementById('root')!).render(
      <ImageTypeExample />,
    )
  })
  .catch((err) => {
    console.error(err)
  })
