import React from 'react'
import styles from './RoomToClick.module.css'

/** Widens its parent's hit area by `room` px on every side. */
const RoomToClick: React.FC<{room: number}> = ({room}) => (
  <div className={styles.room} style={{inset: -room}} />
)

export default RoomToClick
